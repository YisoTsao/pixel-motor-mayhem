// Vehicle Quality Lab stills (docs/vehicles/VEHICLE_QA_REPORT.md). Starts its
// own Vite dev server (references/ is served in dev only), drives
// window.vehicleLab and writes screenshots/vehicles/lab/<shot>.png plus
// reports/vehicles-lab.json (frame stats per shot, page errors).
//   node tools/vehicles/lab-capture.mjs [shot-prefix ...]
import { spawn } from 'node:child_process'
import { mkdirSync, writeFileSync } from 'node:fs'
import { launchGameBrowser } from '../browser.mjs'

const port = 5195
const out = 'screenshots/vehicles/lab'
mkdirSync(out, { recursive: true })
const shots = {
  'v05-hero-master': { car: 'V05', view: 'hero', reference: true },
  'v05-front': { car: 'V05', view: 'front' },
  'v05-side': { car: 'V05', view: 'side' },
  'v05-rear': { car: 'V05', view: 'rear' },
  'v05-top': { car: 'V05', view: 'top' },
  'v05-steer-left': { car: 'V05', view: 'hero', steer: 1 },
  'v05-night-lamps': { car: 'V05', view: 'hero', night: true, lamps: true },
  'v05-night-brake': { car: 'V05', view: 'rear', night: true, brake: true },
  'v05-paint': { car: 'V05', view: 'hero', paint: 3, paint2: 7 },
  'v05-parts': { car: 'V05', view: 'hero', fit: ['M03', 'R04', 'D02', 'X04', 'T03'] },
  'v05-wire': { car: 'V05', view: 'side', wireframe: true },
  'v05-lod1': { car: 'V05', view: 'hero', lod: 1 },
  'v05-lod2': { car: 'V05', view: 'hero', lod: 2 },
  'v01-hero': { car: 'V01', view: 'hero' },
  'compare-front': { mode: 'compare', view: 'front' },
  'compare-hero': { mode: 'compare', view: 'hero' },
  // Hollow cabins: seats and driver only (2026-12-12).
  'cabin-v04': { car: 'V04', view: 'hero' },
  'cabin-v05': { car: 'V05', view: 'hero' },
  'cabin-v06': { car: 'V06', view: 'hero' },
  'cabin-v07': { car: 'V07', view: 'hero' },
  'cabin-v11': { car: 'V11', view: 'hero' },
  'cabin-v12': { car: 'V12', view: 'hero' },
  // V2.0 shared parts and body kits (Phase 6).
  'kit-v04-cowl-scoop': { car: 'V04', view: 'hero', fit: ['K02', 'H03', 'M06'] },
  'kit-v04-drag': { car: 'V04', view: 'front', fit: ['K03', 'Z03'] },
  'kit-v05-carbon-aero': { car: 'V05', view: 'hero', fit: ['K04', 'M07', 'Y06', 'P05', 'U08'] },
  'kit-v05-touge': { car: 'V05', view: 'side', fit: ['K05', 'D07'] },
  'kit-v06-bullbar': { car: 'V06', view: 'hero', fit: ['K06', 'U11', 'U05', 'M08', 'Y05'] },
  'kit-v06-mud': { car: 'V06', view: 'rear', fit: ['K07', 'Z05'] },
  'kit-v07-louvre': { car: 'V07', view: 'rear', fit: ['K08', 'M09', 'D05'] },
  'kit-v07-skirts': { car: 'V07', view: 'hero', fit: ['K09', 'P04', 'H02'] },
  'kit-v11-stacks': { car: 'V11', view: 'hero', fit: ['K10', 'M10', 'P02', 'U07'] },
  'kit-v11-fenders-steer': { car: 'V11', view: 'front', steer: 1, fit: ['K11'] },
  'kit-v12-closed': { car: 'V12', view: 'side', fit: ['K12', 'D06'] },
  'kit-v12-sundae': { car: 'V12', view: 'hero', fit: ['K13', 'Y02', 'P03'] },
  'look-v01-duck': { car: 'V01', view: 'hero', fit: ['U06', 'M10', 'P04', 'D08'] },
  'look-v02-alien': { car: 'V02', view: 'hero', fit: ['U10', 'M05', 'H04'] },
  'drive-drift': { car: 'V05', mode: 'drive', drive: 'drift', until: 5.5 },
  'drive-nitro': { car: 'V05', mode: 'drive', drive: 'nitro', fit: ['N03'], until: 2.3 },
  'drive-brake-night': { car: 'V05', mode: 'drive', drive: 'brake', night: true, lamps: true, until: 4.6 },
}
const pick = process.argv.slice(2)
const chosen = Object.entries(shots).filter(([k]) => !pick.length || pick.some((p) => k.startsWith(p)))
const vite = spawn('npx', ['vite', '--host', '127.0.0.1', '--port', String(port), '--strictPort'], { stdio: 'pipe' })
await new Promise((resolve, reject) => {
  const t = setTimeout(() => reject(new Error('vite did not start')), 60000)
  vite.stdout.on('data', (d) => String(d).includes('Local') && (clearTimeout(t), resolve()))
})
const report = { date: new Date().toISOString(), shots: {}, errors: [] }
const browser = await launchGameBrowser()
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } })
  page.on('pageerror', (e) => report.errors.push(String(e)))
  page.on('response', (r) => r.status() >= 400 && report.errors.push(`${r.status()} ${r.url()}`))
  await page.goto(`http://127.0.0.1:${port}/dev/vehicle-lab/`)
  await page.waitForFunction(() => window.vehicleLab, null, { timeout: 180000 })
  for (const [name, s] of chosen) {
    await page.evaluate((s) => {
      const lab = window.vehicleLab
      lab.capture(!s.reference)
      lab.set({
        mode: s.mode ?? 'show', car: s.car ?? lab.state.car, drive: s.drive ?? 'drift', view: s.view ?? 'hero',
        night: !!s.night, lamps: !!s.lamps, brake: !!s.brake, wireframe: !!s.wireframe, reference: !!s.reference,
        lod: s.lod ?? 0, paint: s.paint ?? 0, paint2: s.paint2 ?? 0, autoRotate: false,
      })
      for (const part of ['M01', 'R01', 'D01', 'X01', 'T01', 'N01', 'Y01', 'P01', 'Z01', 'H01', 'U01', 'K01', ...(s.fit ?? [])]) lab.fit(part)
      const steer = document.querySelector('#panel input[type=range]')
      lab.state.steer = s.steer ?? 0
      if (steer) steer.value = String(lab.state.steer)
    }, s)
    if (s.until) await page.waitForFunction((t) => window.vehicleLab.phase() >= t, s.until, { timeout: 180000 })
    await page.evaluate(() => window.vehicleLab.frames(6))
    await page.screenshot({ path: `${out}/${name}.png` })
    report.shots[name] = await page.evaluate(() => ({ ...window.vehicleLab.stats }))
    console.log(name, JSON.stringify(report.shots[name]))
  }
} finally {
  await browser.close()
  vite.kill()
}
writeFileSync('reports/vehicles-lab.json', JSON.stringify(report, null, 1) + '\n')
console.log('page errors:', report.errors.length ? '\n' + report.errors.join('\n') : 0)
