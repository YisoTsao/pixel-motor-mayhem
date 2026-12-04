import type { Car } from './physics'
export class Feedback {
  audio: AudioContext
  master: GainNode
  motor: OscillatorNode
  motorGain: GainNode
  tire: AudioBufferSourceNode
  tireGain: GainNode
  lastImpact = 0
  enabled = true
  music = true
  beat = 0
  nextBeat = 0
  constructor(audio: AudioContext) {
    this.audio = audio
    this.master = audio.createGain()
    this.master.gain.value = 0
    this.master.connect(audio.destination)
    const filter = audio.createBiquadFilter()
    filter.type = 'lowpass'
    filter.frequency.value = 370
    filter.connect(this.master)
    this.motor = audio.createOscillator()
    this.motor.type = 'sawtooth'
    this.motorGain = audio.createGain()
    this.motorGain.gain.value = 0
    this.motor.connect(this.motorGain).connect(filter)
    this.motor.start()
    const samples = audio.createBuffer(1, audio.sampleRate, audio.sampleRate),
      data = samples.getChannelData(0)
    let seed = 13
    for (let i = 0; i < data.length; i++) {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
      data[i] = seed / 2147483648 - 1
    }
    this.tire = audio.createBufferSource()
    this.tire.buffer = samples
    this.tire.loop = true
    this.tireGain = audio.createGain()
    this.tireGain.gain.value = 0
    const band = audio.createBiquadFilter()
    band.type = 'bandpass'
    band.frequency.value = 1600
    this.tire.connect(band).connect(this.tireGain).connect(this.master)
    this.tire.start()
  }
  tone(hz: number, end: number, duration: number, level = 0.06, delay = 0) {
    if (!this.enabled || this.audio.state !== 'running') return
    const now = this.audio.currentTime + delay,
      o = this.audio.createOscillator(),
      g = this.audio.createGain()
    o.type = 'triangle'
    o.frequency.setValueAtTime(hz, now)
    o.frequency.exponentialRampToValueAtTime(end, now + duration)
    g.gain.setValueAtTime(level, now)
    g.gain.exponentialRampToValueAtTime(0.0001, now + duration)
    o.connect(g).connect(this.master)
    o.start(now)
    o.stop(now + duration)
    o.onended = () => {
      o.disconnect()
      g.disconnect()
    }
  }
  update(car: Car, driving: boolean, audible: boolean) {
    const now = this.audio.currentTime
    this.master.gain.setTargetAtTime(audible && this.enabled ? 0.48 : 0, now, 0.025)
    if (audible && this.enabled && this.music && this.audio.state === 'running') {
      // An original eight-bar shuffle. Schedule off the audio clock, with short
      // envelopes so pausing the master bus cuts every instrument together.
      if (this.nextBeat < now - 0.12) this.nextBeat = now
      while (this.nextBeat < now + 0.08) {
        const step = this.beat % 8,
          bar = Math.floor(this.beat / 8) % 8,
          root = [45, 45, 50, 45, 52, 50, 45, 52][bar],
          bass = [0, 7, 9, 7, 0, 7, 10, 9][step]
        const frequency = (n: number) => 440 * Math.pow(2, (n - 69) / 12),
          delay = Math.max(0, this.nextBeat - now)
        this.tone(frequency(root + bass), frequency(root + bass), 0.14, 0.032, delay)
        if (step % 2 === 1) {
          this.tone(frequency(root + 16), frequency(root + 16), 0.082, 0.014, delay)
          this.tone(frequency(root + 19), frequency(root + 19), 0.082, 0.012, delay)
        }
        if (step % 4 === 0) this.tone(108, 42, 0.083, 0.032, delay)
        if (step === 6 && bar % 2 === 1)
          this.tone(frequency(root + 22), frequency(root + 24), 0.17, 0.023, delay)
        this.nextBeat += (step % 2 ? 0.39 : 0.61) * (driving ? 0.43 : 0.53)
        this.beat++
      }
    } else this.nextBeat = now
    this.motorGain.gain.setTargetAtTime(driving ? 0.05 + car.throttle * 0.025 : 0, now, 0.06)
    this.motor.frequency.setTargetAtTime(
      38 + Math.abs(car.speed) * 3.7 + (car.boosting ? 22 : 0),
      now,
      0.045,
    )
    const skid =
      car.contacts > 0 && Math.abs(car.speed) > 6 ? Math.min(1, Math.abs(car.slip) * 1.8) : 0
    this.tireGain.gain.setTargetAtTime(
      driving ? skid * 0.1 + (car.boosting ? 0.07 : 0) + (car.surfaceFactor < 0.9 ? 0.022 : 0) : 0,
      now,
      0.06,
    )
    if (driving && car.impactCooldown > 0.21 && now - this.lastImpact > 0.28) {
      this.tone(88, 30, 0.12, 0.1)
      this.lastImpact = now
    }
  }
}
