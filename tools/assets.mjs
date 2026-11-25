import { execFileSync } from 'node:child_process'
import { existsSync } from 'node:fs'
const mac = '/Applications/Blender.app/Contents/MacOS/Blender'
const run = (cmd, args) => execFileSync(cmd, args, { stdio: 'inherit' })
run('python3', ['tools/palette.py'])
run('python3', ['tools/vehicle.py'])
run(process.env.BLENDER_BIN || (existsSync(mac) ? mac : 'blender'), [
  '--background',
  '--factory-startup',
  '--python-exit-code',
  '1',
  '--python',
  'tools/blender_asset.py',
])
run('python3', ['tools/validate.py'])
run('npx', ['--no-install', 'tsx', 'tools/bake-track.ts'])
