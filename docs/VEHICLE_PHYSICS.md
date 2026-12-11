# 10｜車輛物理與駕駛控制規格 v1.1

## 1. 設計契約

Arcade-Sim Hybrid：可預測、可救車、容易上手，保留慣性、抓地極限、地形與跳躍。不是完整輪胎有限元素模擬。所有公式與係數是初調假設，須經 PHYSICS_TEST_SPEC 實測，不宣稱完美。物理以本文件為權威；車型與配件以 VEHICLE_TUNING / VEHICLE_DESIGN 為權威；美術與 UI 保持 v1.0。三視角共用物理；Sprite Stack/封閉 mesh 不得當作物理形狀。Bot 不可使用額外物理特權。

採 Rapier dynamic rigid body 為唯一位置、速度、姿態積分權威；自製 controller 每步提供力、衝量及受限扭矩。禁止再以自行積分位置覆蓋剛體；禁止每幀 setTranslation、硬改水平速度、為轉彎直接旋轉 mesh 假裝物理。僅合法重置允許瞬移。若原型已有其他方案，先記錄遷移與比較，正式 gate 以此契約為準。

## 2. 單位、座標與步進

SI：m、kg、s、N、rad；UI km/h = 3.6 × 水平速度。Three/Rapier +Y 向上、車頭 local +Z、local +X 向右。正轉向為向右，yaw 繞 +Y。g=(0,-9.81,0)。固定 dt=1/60 s；每 render frame 累加 clamp(frameDelta,0,0.1)，最多 6 substeps，超額時間記錄 droppedTime，不能以大 dt 補跑。離線暫停清除 accumulator；失焦清除鍵盤。前後 state 插值渲染（四元數 slerp），攝影機不可回寫物理。每 tick：讀 input → wheel raycast → surface/normal → controller forces → world.step → contacts/energy/race → snapshot。每 step 清除本 controller 上一步的持續力/扭矩，再統一施力；勿清除其他系統未提交的力。

符號：clamp(x,a,b)、lerp(a,b,t)、saturate(x)=clamp(x,0,1)，smooth(x)=x²(3−2x)（輸入先 clamp）；expApproach(x,target,tau)=target+(x−target)exp(−dt/tau)。所有向量在世界或明示局部座標，角度計算使用 rad。投影 P(v,n)=v−n dot(v,n)。

## 3. 接地、懸吊與車身

每車四個 wheel anchor 由掛點與 wheelbase/trackWidth 決定；向車身局部下方 raycast，排除自身、其他車、trigger，取合法可行駛 collider。ray 長度 restLength+travel+radius。壓縮 x=clamp(restLength−(hitDistance−radius),−travel,travel)，壓縮速度可用接觸點相對地面速度在 ray 方向投影（向下為正）。每輪 spring k=(m/4)(2π f)^2，damper c=2ζ sqrt(k m/4)，Fz=clamp(k x+c xDot,0,2.5 m g/4)。只在命中且距離有效時施力，失去接觸不施向上力。地面法線與車身向上差過大或地表坡度 > 45° 時不視為可行駛。懸吊力沿車身上方向，輪胎力切於地面；四輪接觸點透過 addForceAtPoint 形成自然 pitch/roll；預設 f=3.2Hz、ζ=0.85、restLength=0.32、travel=0.22、radius 依車型。靜態下沉約 mg/(4k)，調整模型輪軸高度對齊，而非抬高可視車讓它漂浮。

接地狀態：≥2 輪有效為 grounded，1 輪 transitional，0 輪 airborne；兩 tick debounce 用於聲光及甩尾狀態，不延遲施力。以加權法線 n=normalize(sum(Fz_i n_i)) 計算駕駛平面；無接觸用世界 up 作回饋參考。body collider 使用圓角盒/凸包，質量與重心明確設定，禁止 collider 密度與 explicit mass 重複累加；重心相對地面高度見 tuning。保留 yaw/pitch/roll DOF，不能鎖死俯仰。穩定輔助使用 torque = clamp(Kp × tiltError − Kd × angularVelocityPerp, 上限)，地面向目標法線回正、空中弱化；上限地面 1.2 m g × trackWidth，空中 0.08 m g × trackWidth。禁止姿態瞬間重置。橫向 anti-roll 可選：左右壓縮差 × kAntiRoll，等量反向施力，保持總力，不允許拉住空中輪；先從 0 開始調校。

重量轉移診斷（不是另外施力）：ΔF_long=m a_long h/L；ΔF_lat=m a_lat h/T。前軸制動時增載，外側輪轉彎時增載。實際 Fz 由懸吊求得；不得再疊加公式造成雙重重量轉移。

## 4. 加速、減速、引擎與阻力

在地面切平面建立 f=normalize(P(bodyForward,n))，r=normalize(n×f)。vLong=dot(v,f)，vLat=dot(v,r)。基準 V=26 m/s、A=9 m/s²、B=14 m/s²、倒車 6 m/s。套用車型及零件乘數見 tuning。輸入 throttle、brake 分開 [0,1]，鍵盤 S 先制動，|vLong|<0.5 且持續 0.15 s 才倒車；反向操作同理先煞車。油門 smoothing τ=0.08s、轉向 τ=0.10s，煞車 τ=0.05s；煞車優先於油門。

用單速等效引擎扭力曲線代替複雜變速箱。令 q=abs(vLong)/max(Vtarget,0.1)。driveFade=1−smooth((q−0.65)/0.35)，阻力加速度 d(v)=cRoll+cDrag v²（cRoll=0.30 m/s²、cDrag=0.0012 1/m）。前進引擎力 Fengine=m throttle [A × driveFade + d(Vtarget) × smooth(q)]；在目標速度全油門時平衡阻力，超過目標則令引擎力不超過上述補償項且加額外柔性限速阻力 m × 3 × max(0,abs(vLong)−Vtarget)（速度超限時才作用，沿速度反向）。Turbo 結束不硬截速度。低速阻力使用 sign(vLong)×min(d(vLong),abs(vLong)/dt)，避免零速抖動。引擎等效輪上扭矩 T=Fengine×radius，若展示 RPM，使用 900+6500×clamp(q,0,1)，加虛擬換檔聲效但不影響物理；不假裝是真實引擎曲線。無油門時只受滾阻、空阻及制動；空中只保留弱空阻。煞車請求 Fbrake=−m B brake sign(vLong)，近零限制不跨零；倒車同一模型，A×0.55、V=6，方向反向。坡道重力由 Rapier 自然產生，不再另加 g sinθ。

2026-12-07 v01-r2 沿用等效引擎曲線，並在前進推力加入五段自動換檔的扭力變化。換檔點依裝配後的柏油基準極速固定在 23%、43%、63%、82%，起步扭力從 86% 漸增，換檔附近平順減少最多 14% 推力。檔位內的速度比例用於虛擬 RPM，供儀表與引擎聲使用。

## 5. 轉彎、輪胎與側滑

> 2026-12-04 起改為街機轉向，轉向輸入不平滑、yaw 以 50 ms 追蹤目標，詳 docs/planning/DECISION_LOG.md 與 src/physics.ts `arcade`。本節以下公式為原始基準。

2026-12-07 v01-r2 抓地轉入／回正時間常數為 110／75 ms，yaw 追蹤 55 ms，低速至高速的前輪最大轉角為 33° 至 12°，yaw 目標的橫向加速度上限為 1.32g。甩尾時隨滑移混合補回最多 2° 前輪轉角。

Bicycle model 提供期望 yaw rate，不單獨積分車身。δ=steer × lerp(35°,14°,smooth(abs(vLong)/V)) × steerMultiplier，限制 |δ|≤45°。κ=tan(δ)/L；ωref=vLong κ；低/高速 yaw cap=lerp(105°,55°,smooth(abs(vLong)/V))×steerMultiplier。抓地極限 |ωref|≤μ g/max(abs(vLong),2)；近零時不允許原地旋轉。轉向前輪角度 δ 由視覺與輪胎共用；後輪 δ=0。倒車 yaw 符號自然翻轉。

每輪以 v_i=body.linvel + angularVelocity×(wheelContact−COM) − groundVelocity 取得相對速度，f_i/r_i 為輪胎朝向投影至法線。u=dot(v_i,f_i), w=dot(v_i,r_i)。slip angle α=atan2(w,max(abs(u),1.5))；F_lat_req=−Cα α，Cα=m×g×1.4/4（N/rad），可用 tuning stiffnessScale。低速採同號黏滯側向阻尼並平滑混合，避免近零抖動。縱向引擎/煞車/阻力請求分配到有效輪，依 Fz 權重分配（首版四輪驅動街機模型）。每輪抓地圓：limit=μ_i Fz_i；scale=min(1,limit/max(hypot(F_long_req,F_lat_req),ε))；F_i=f_i F_long_req scale + r_i F_lat_req scale。施於接觸點。μ_i=clamp(地表抓地×車型 grip×零件 grip×driftGrip,0.20,1.50)。同一抓地預算不得同時滿額煞車與轉彎。

街機 yaw assist：grounded 時 τyaw=clamp(I_y×(ωref−ωactual)/0.22,±0.25 m g L) × availableGripFactor；availableGripFactor=clamp(1−mean(輪胎飽和比例),0,1)，沿地面法線；只補不足的 yaw，不直接覆蓋角速度。空中停用地面 yaw assist。此輔助與輪胎力必須一起測試，避免過度轉向；關閉輔助也應可正常行駛。

## 6. 甩尾

進入條件：grounded、前進 vLong≥10、|steer|≥0.15、drift 按住且未重置/碰撞冷卻。狀態 Grip→Entering→Drift→Recovering→Grip；drift blend 以 0.18s 進入、0.30s 回復，rear μ 乘 lerp(1,0.58,blend)，front μ 乘 lerp(1,0.90,blend)，後輪側向 stiffness ×lerp(1,0.55,blend)。允許反打方向，使用車身速度滑移 β=atan2(vLat,max(abs(vLong),1.5))；當 |β|>45° 漸進增加回正與後輪抓地，不直接改 yaw。|β|>65° 停止得分，防原地旋轉。有效能量：速度≥10、12°≤|β|≤45°、有效向前位移、非碰撞/空中/重置，rate=12×driftEnergyMultiplier 點/s；短暫失效超過 0.2s 重置 combo。0.6/1.4/2.5s 火花段位不另加隱藏速度。尾流需前方 3–10m、夾角≤20°、持續0.8s、可見且同向，每秒+4；合計上限16，能量 clamp 0–100。Boost 中禁止蓄能，防永久加速。

甩尾延續（2026-12-11，使用者：甩尾往左右兩側滑、往前太少）：甩尾中（blend≥0.1、接地≥3 輪、|v|>3、非碰撞冷卻）超過 `driftSlipDeg`=19° 滑移的側向速度，以 `driftCarve`=3.2/s×blend 的速率轉向車頭方向，移除量的 `driftKeep`=85% 換回前進速度（以剛體衝量施加，Rapier 仍是唯一積分器）。實測（`npx tsx tools/drift-forward.ts`，38 m/s、轉向 0.75、按住 9 秒）：改前滑移 35°、速度方向每秒只轉約 0.2 rad、9 秒後 18 m/s；改後滑移穩定約 26°、轉向率 0.66 rad/s（抓地過彎 0.51）、9 秒後 30 m/s。P04/P06 甩尾得分帶（12°–45°）不變。

## 7. Turbo／氮氣

Shift 邊沿或按住且未 latch、能量≥25、未重置，啟動最多3s；耗能30/s（R02 ×1.15）；速度目標×1.22（R02 ×1.28），加速度×1.35。boost blend 0.15s 上升、0.25s 下降；最後一步能量不足按剩餘比例施力，不產生負能量。鬆鍵/能量耗完/達3s停止，須鬆鍵再觸發；空中不提供額外推力，耗能暫停但3秒計時繼續。引擎推力仍受抓地限制；不直接 velocity*=1.22。改裝 Engine Turbo 是靜態零件，與氮氣狀態不同。退出 boost 由阻力自然回落。攝影機 FOV 增量 5–8°、正交 zoom −5%（可關閉），尾焰、風聲、速度線不改物理。

## 8. 坡道、飛躍、空中控制與落地

坡道是連續 collider，建議首版 8–18°、平滑接縫；起飛由最後接觸消失及剛體速度自然形成，不另外加跳躍速度。自由飛行參考 y(t)=y0+vy0 t−0.5gt²，x(t)=x0+vx0 t；等高落地 T=2vy0/g，射程 R=v²sin(2θ)/g，最高點 H=vy0²/(2g)。例如 v=20m/s、θ=15° 的理想射程約20.4m、升高約1.37m，實際受懸吊/地形影響，需測。設計落地區需留餘量；不把射程當保證。

空中無輪胎推力與甩尾能量；只允許有限 yaw/pitch torque，角速度上限 yaw 25°/s、pitch 20°/s，輔助不改線性速度。落地以第一個有效接觸的相對法線速度 vImpact 判定；<3m/s 輕、3–7 中、>7 重，僅影響音效、震動及短暫操控恢復（0.15/0.30/0.50s），能量不因空中自動增加。禁止落地吸附 teleport。落地初始垂直反彈由懸吊和 collider restitution 決定。翻覆 up·worldUp<0.25 持續1.2s、卡住4s或出界允許統一重置；玩家 R 按鍵也走同一路徑，回最近合法安全點、速度與角速度清零、1秒停頓、1秒車車碰撞免疫（牆仍碰撞），保留合法 CP，避免捷徑作弊。

## 9. 碰撞與回饋

車車/車牆 dynamic contact 由 Rapier solver 解決，CCD 開啟；車體 restitution 初值0.08、摩擦0.15（輪胎摩擦由 controller 管理），場景固定 collider，移動平台由 kinematic body 給接觸速度。不得手寫第二套反彈或額外扣除同一碰撞速度。碰撞前相對法線速度或求解器 impulse 作為強度，>2m/s 觸發聲光，單對 contact 0.2s 冷卻；>5m/s 可觸發王冠轉移依 GAME_DESIGN 的模式規則，不直接改物理。撞擊後 0.25s 暫停 drift 得分。輕車受撞擊較大源自質量，不用隨機力。避免多車重疊出生；CCD 仍須以最大改裝+boost速度實測。

## 10. 視覺、音效、攝影機

車輪 spin += 實際 longitudinal wheel speed/radius×dt；前輪 steer=δ；輪軸高度由懸吊壓縮；側傾/俯仰先取剛體實際姿態，再加受限的局部動畫（±3°），不雙重放大。像素煙霧從接地點依滑移量發射；胎痕只有接地且有足夠滑移時生成，使用固定容量池。引擎音 pitch 依虛擬 RPM、負載；甩尾聲依 |β|、抓地與地表，Turbo 疊加推進聲。第一人稱相機在 cockpit anchor，穩定 roll/震動上限、可關 motion effects；第三人稱追車 spring damping、碰撞避障；斜俯視正交前視量與 zoom 隨速度平滑改變。切換 C 僅改 camera，保持輸入、速度、排名、能量、車身位置；FOV 不影響 UI 速度。

## 11. TypeScript 實作骨架（介面示意，非已可執行引擎）

```ts
type Input = { throttle: number; brake: number; steer: number; drift: boolean; boost: boolean; reset: boolean };
type Vec = { x: number; y: number; z: number };
type WheelForce = { longitudinal: number; lateral: number };
const clamp = (x:number,a:number,b:number)=>Math.max(a,Math.min(b,x));
const smooth = (x:number)=>{ const t=clamp(x,0,1); return t*t*(3-2*t); };
export function gripLimit(long:number,lat:number,mu:number,fz:number):WheelForce {
  const s=Math.min(1,Math.max(0,mu*fz)/Math.max(1e-6,Math.hypot(long,lat)));
  return {longitudinal:long*s,lateral:lat*s};
}
export function driveRequest(speed:number,target:number,accel:number,mass:number,throttle:number) {
  const q=Math.abs(speed)/Math.max(target,0.1);
  const drag=(v:number)=>0.30+0.0012*v*v;
  const fade=1-smooth((q-0.65)/0.35);
  return mass*clamp(throttle,0,1)*(accel*fade+drag(target)*smooth(q));
}
export function steeringTarget(v:number,steer:number,L:number,V:number,mu:number,mult:number) {
  const t=smooth(Math.abs(v)/Math.max(V,0.1));
  const rad=Math.PI/180;
  const delta=clamp(steer*(35+(14-35)*t)*mult,-45,45)*rad;
  const cap=Math.min((105+(55-105)*t)*rad*mult,mu*9.81/Math.max(Math.abs(v),2));
  return {delta,yawRate:clamp(v*Math.tan(delta)/L,-cap,cap)};
}
// VehicleController.preStep: read contacts, derive tuning, update drift/boost,
// calculate spring + tire forces, apply at points and bounded assist torque.
// World.step exactly once; postStep reads contacts, updates events and telemetry.
```

建議模組：`physics/VehicleController.ts`、`WheelContact.ts`、`Suspension.ts`、`TireModel.ts`、`Powertrain.ts`、`DriftState.ts`、`BoostState.ts`、`SurfaceResolver.ts`、`VehicleTuning.ts`、`PhysicsTelemetry.ts`、`FixedStepWorld.ts`。先完成純函式單元測試，再串接 Rapier。實際 Rapier API、版本與 collider mass/inertia 設置以安裝版本確認；不得將此示意當作完整可直接運行的程式。
