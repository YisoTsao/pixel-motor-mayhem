import R from '@dimforge/rapier3d-compat'
import { Car, dt, type Input } from './physics'
function sample(c: Car, input: Input, tick: number) {
  return {
    tick,
    input,
    position: c.body.translation(),
    rotation: c.body.rotation(),
    velocity: c.body.linvel(),
    angularVelocity: c.body.angvel(),
    speed: c.speed,
    gear: c.gear,
    rpm: c.rpm,
    slipRadians: c.slip,
    energy: c.energy,
    contacts: c.contacts,
    wheelLoadN: [...c.wheelLoad],
    compressionM: [...c.compression],
    drift: c.drift,
    driftComboSeconds: c.driftTicks * dt,
    sparkStage: c.sparkStage,
    boost: c.boosting,
  }
}
export class LabRecording {
  private count = 0
  private capacity = 60 * 60 * 5
  private samples: ReturnType<typeof sample>[] = []
  reset() {
    this.count = 0
    this.samples = []
  }
  record(c: Car, input: Input) {
    this.samples[this.count % this.capacity] = sample(c, input, this.count++)
  }
  download(c: Car, dropped: number) {
    const offset = this.count > this.capacity ? this.count % this.capacity : 0
    const data = {
      revision: 'v01-r2',
      dt,
      rapier: R.version(),
      environment: navigator.userAgent,
      config: c.config,
      droppedTime: dropped,
      ticks: this.count,
      retained: this.samples.length,
      frames: this.samples.slice(offset).concat(this.samples.slice(0, offset)),
    }
    const url = URL.createObjectURL(new Blob([JSON.stringify(data)], { type: 'application/json' })),
      anchor = document.createElement('a')
    anchor.href = url
    anchor.download = 'motorville-v01-telemetry.json'
    anchor.click()
    setTimeout(() => URL.revokeObjectURL(url), 3000)
  }
}
