import R from '@dimforge/rapier3d-compat'
import {Car,createWorld,idle} from '../src/physics'
await R.init()
const world=createWorld(),car=new Car(world)
for(let i=0;i<780;i++){
 const input=i<300?idle():{...idle(),gas:1,drift:i>=600,turn:i>=600?.75:0}
 car.step(input);world.step()
 if(i>=599&&i%8===0)console.log(i-600,'speed',car.speed.toFixed(1),'slip',Math.round(car.slip*180/Math.PI),'yaw',car.actualYaw.toFixed(2),'front',(car.angle*180/Math.PI).toFixed(0),'load',car.wheelLoad.map(Math.round).join(','))
}
world.free()
