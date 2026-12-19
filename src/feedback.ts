import type { Car } from './physics'

// Each track lists its Ogg first and an MP3 fallback for browsers without Ogg.
const tracks = {
  garage: ['chilllofir-loop.ogg', 'chilllofir-loop.mp3'],
  race: ['black_diamond_racing.mp3'],
  results: ['Winning_the_race.ogg', 'Winning_the_race.mp3'],
} as const
type Track = keyof typeof tracks
type MusicScene = Track | 'menu' | 'results'
const raceEffects = ['countdown_beep', 'countdown_go_beep', 'countdown_go', 'crash_thud', 'nitro_boost', 'victory_jingle', 'checkpoint'] as const
type Effect = (typeof raceEffects)[number] | 'ui_hover'
/**
 * Short game cues beyond the engine, tyres, crashes and music (2026-12-17).
 * Recorded clips where the pack has one; the rest are soft synth chimes in the
 * same voice as the countdown, so nothing new is downloaded.
 */
export type Cue =
  | 'hover' // pointer over a button (mouse only)
  | 'grid' // countdown starts on the grid (the "3")
  | 'tick' // countdown 2 and 1
  | 'go' // GO
  | 'lap' // a lap done, more to go
  | 'pit' // pit upgrade fitted
  | 'reset' // car put back on the road
  | 'overtake' // the player gains a place
  | 'turbo' // turbo energy back above the 25 % needed to fire
  | 'coin' // tokens paid: results, claimed award
  | 'pause'
  | 'resume'
export class Feedback {
  audio: AudioContext
  master: GainNode
  motor: OscillatorNode
  motorGain: GainNode
  tire: AudioBufferSourceNode
  tireGain: GainNode
  lastImpact = 0
  /** Sound effects on (volume above 0 and not muted by the platform). */
  enabled = true
  /** Settings sliders, 0–1. */
  soundVolume = 1
  musicVolume = 1
  /** Platform mute (CrazyGames): silences music too. */
  muted = false
  /** Effects bus: every non-music sound goes through it, scaled by soundVolume. */
  fx: GainNode
  beat = 0
  nextBeat = 0
  private clips = new Map<string, Promise<AudioBuffer | undefined>>()
  private buffers = new Map<string, AudioBuffer>()
  private musicTracks = new Map<Track, Promise<AudioBuffer | undefined>>()
  private musicBuffers = new Map<Track, AudioBuffer>()
  private musicOffsets = { garage: 0, race: 0, results: 0 }
  private musicPlaying?: { track: Track; source: AudioBufferSourceNode; startedAt: number }
  private musicGain: GainNode
  private wasBoosting = false
  private turboReady = true
  constructor(audio: AudioContext) {
    this.audio = audio
    this.master = audio.createGain()
    this.master.gain.value = 0
    this.master.connect(audio.destination)
    this.fx = audio.createGain()
    this.fx.connect(this.master)
    this.musicGain = audio.createGain()
    this.musicGain.gain.value = 0.25
    this.musicGain.connect(this.master)
    const filter = audio.createBiquadFilter()
    filter.type = 'lowpass'
    filter.frequency.value = 370
    filter.connect(this.fx)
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
    this.tire.connect(band).connect(this.tireGain).connect(this.fx)
    this.tire.start()
  }
  tone(hz: number, end: number, duration: number, level = 0.06, delay = 0, out: AudioNode = this.fx) {
    if ((out === this.fx && !this.enabled) || this.audio.state !== 'running') return
    const now = this.audio.currentTime + delay,
      o = this.audio.createOscillator(),
      g = this.audio.createGain()
    o.type = 'triangle'
    o.frequency.setValueAtTime(hz, now)
    o.frequency.exponentialRampToValueAtTime(end, now + duration)
    g.gain.setValueAtTime(level, now)
    g.gain.exponentialRampToValueAtTime(0.0001, now + duration)
    o.connect(g).connect(out)
    o.start(now)
    o.stop(now + duration)
    o.onended = () => {
      o.disconnect()
      g.disconnect()
    }
  }
  /** Soft sine bell with a short attack: replaces the square-wave chip clips. */
  chime(hz: number, duration = 0.2, level = 0.05, delay = 0) {
    if (!this.enabled || this.audio.state !== 'running') return
    const now = this.audio.currentTime + delay,
      o = this.audio.createOscillator(),
      h = this.audio.createOscillator(),
      hg = this.audio.createGain(),
      g = this.audio.createGain()
    o.type = 'sine'
    h.type = 'sine'
    o.frequency.setValueAtTime(hz, now)
    h.frequency.setValueAtTime(hz * 2, now)
    hg.gain.value = 0.18
    g.gain.setValueAtTime(0.0001, now)
    g.gain.exponentialRampToValueAtTime(level, now + 0.012)
    g.gain.exponentialRampToValueAtTime(0.0001, now + duration)
    o.connect(g)
    h.connect(hg).connect(g)
    g.connect(this.fx)
    o.start(now)
    h.start(now)
    o.stop(now + duration)
    h.stop(now + duration)
    o.onended = () => {
      o.disconnect()
      h.disconnect()
      hg.disconnect()
      g.disconnect()
    }
  }
  private loadClip(path: string) {
    const cached = this.clips.get(path)
    if (cached) return cached
    const request = fetch(import.meta.env.BASE_URL + 'assets/music/' + path)
      .then((response) => {
        if (!response.ok) throw new Error('Audio asset unavailable: ' + path)
        return response.arrayBuffer()
      })
      .then((bytes) => this.audio.decodeAudioData(bytes))
      .then((buffer) => {
        this.buffers.set(path, buffer)
        return buffer
      })
      .catch(() => undefined)
    this.clips.set(path, request)
    return request
  }
  private effectPath(name: Effect) {
    return 'driftfizz-sfx/' + name + '.wav'
  }
  /**
   * The countdown can be heard: sound is off, or the context runs and the
   * beep clip is decoded (the race waits on this before it counts down).
   */
  countdownReady() {
    if (!this.enabled) return true
    return this.audio.state === 'running' && this.buffers.has(this.effectPath('countdown_beep'))
  }
  async prepareRace() {
    for (const name of [...raceEffects, 'ui_hover'] as const) await this.loadClip(this.effectPath(name))
  }
  /** Fetch and decode the garage/results tracks ahead of time, so the
   *  results music starts on the results screen instead of seconds later. */
  prepareMusic() {
    for (const track of ['garage', 'results'] as const) {
      if (this.musicTracks.has(track)) continue
      const request = (async () => {
        for (const path of tracks[track]) {
          const buffer = await this.loadClip(path)
          if (buffer) {
            this.musicBuffers.set(track, buffer)
            return buffer
          }
        }
      })()
      this.musicTracks.set(track, request)
    }
  }
  effect(name: Effect, level: number) {
    if (!this.enabled || this.audio.state !== 'running') return false
    const path = this.effectPath(name)
    const buffer = this.buffers.get(path)
    if (!buffer) {
      void this.loadClip(path)
      return false
    }
    const source = this.audio.createBufferSource()
    const gain = this.audio.createGain()
    source.buffer = buffer
    gain.gain.value = level
    source.connect(gain).connect(this.fx)
    source.onended = () => {
      source.disconnect()
      gain.disconnect()
    }
    source.start()
    return true
  }
  private lastHover = 0
  cue(name: Cue) {
    switch (name) {
      case 'hover': {
        // A quiet tick; mice sweeping across a menu would otherwise buzz.
        const now = this.audio.currentTime
        if (now - this.lastHover < 0.07) return
        this.lastHover = now
        this.effect('ui_hover', 0.35)
        return
      }
      // Start-light bells (2026-12-18, softened the same day): a short E5 for
      // 3, 2, 1 and a long E6 for GO, with the old GO flourish quietly under it.
      case 'grid':
      case 'tick':
        if (!this.effect('countdown_beep', 0.26)) this.chime(659, 0.3, 0.05)
        return
      case 'go':
        if (!this.effect('countdown_go_beep', 0.24)) this.chime(1319, 0.6, 0.045)
        this.effect('countdown_go', 0.2)
        return
      case 'lap':
        if (!this.effect('checkpoint', 0.3)) this.chime(784, 0.2, 0.05)
        return
      case 'pit':
        this.chime(587, 0.12, 0.05)
        this.chime(880, 0.22, 0.05, 0.08)
        return
      case 'reset':
        this.tone(700, 260, 0.26, 0.045)
        return
      case 'overtake':
        this.chime(988, 0.14, 0.035)
        return
      case 'turbo':
        this.chime(1175, 0.12, 0.03)
        this.chime(1568, 0.18, 0.03, 0.06)
        return
      case 'coin':
        this.chime(1319, 0.1, 0.045)
        this.chime(1760, 0.24, 0.045, 0.07)
        return
      case 'pause':
        this.chime(659, 0.1, 0.035)
        this.chime(494, 0.16, 0.035, 0.06)
        return
      case 'resume':
        this.chime(494, 0.1, 0.035)
        this.chime(659, 0.16, 0.035, 0.06)
    }
  }
  private updateMusic(now: number, track?: Track) {
    const playing = this.musicPlaying
    if (playing?.track === track) return
    if (playing) {
      this.musicOffsets[playing.track] = (this.musicOffsets[playing.track] + now - playing.startedAt) % playing.source.buffer!.duration
      playing.source.stop()
      playing.source.disconnect()
      this.musicPlaying = undefined
    }
    if (!track) return
    if (!this.musicTracks.has(track)) {
      const request = (async () => {
        for (const path of tracks[track]) {
          const buffer = await this.loadClip(path)
          if (buffer) {
            this.musicBuffers.set(track, buffer)
            return buffer
          }
        }
      })()
      this.musicTracks.set(track, request)
    }
    const buffer = this.musicBuffers.get(track)
    if (!buffer) return
    const source = this.audio.createBufferSource()
    source.buffer = buffer
    source.loop = true
    source.connect(this.musicGain)
    source.start(now, this.musicOffsets[track])
    this.musicPlaying = { track, source, startedAt: now }
  }
  update(car: Car, driving: boolean, audible: boolean, scene: MusicScene = driving ? 'race' : 'menu') {
    const now = this.audio.currentTime
    this.master.gain.setTargetAtTime(audible && !this.muted ? 0.48 : 0, now, 0.025)
    this.fx.gain.setTargetAtTime(this.soundVolume, now, 0.025)
    this.musicGain.gain.setTargetAtTime(0.25 * this.musicVolume, now, 0.025)
    const musicOn = audible && !this.muted && this.musicVolume > 0 && this.audio.state === 'running'
    this.updateMusic(now, musicOn && (scene === 'garage' || scene === 'race' || scene === 'results') ? scene : undefined)
    if (musicOn && scene !== 'results' && !this.musicPlaying) {
      // An original eight-bar shuffle. Schedule off the audio clock, with short
      // envelopes so pausing the master bus cuts every instrument together.
      if (this.nextBeat < now - 0.12) this.nextBeat = now
      while (this.nextBeat < now + 0.08) {
        const step = this.beat % 8,
          bar = Math.floor(this.beat / 8) % 8,
          root = [45, 45, 50, 45, 52, 50, 45, 52][bar],
          bass = [0, 7, 9, 7, 0, 7, 10, 9][step]
        const frequency = (n: number) => 440 * Math.pow(2, (n - 69) / 12),
          delay = Math.max(0, this.nextBeat - now),
          // The shuffle is music: it plays on the music bus (0.25 there, so
          // levels are ×4 to keep its old loudness at full volume).
          play = (from: number, to: number, length: number, level: number) =>
            this.tone(from, to, length, level * 4, delay, this.musicGain)
        play(frequency(root + bass), frequency(root + bass), 0.14, 0.032)
        if (step % 2 === 1) {
          play(frequency(root + 16), frequency(root + 16), 0.082, 0.014)
          play(frequency(root + 19), frequency(root + 19), 0.082, 0.012)
        }
        if (step % 4 === 0) play(108, 42, 0.083, 0.032)
        if (step === 6 && bar % 2 === 1)
          play(frequency(root + 22), frequency(root + 24), 0.17, 0.023)
        this.nextBeat += (step % 2 ? 0.39 : 0.61) * (driving ? 0.43 : 0.53)
        this.beat++
      }
    } else this.nextBeat = now
    this.motorGain.gain.setTargetAtTime(driving ? 0.05 + car.throttle * 0.025 : 0, now, 0.06)
    this.motor.frequency.setTargetAtTime(
      38 + (car.rpm - 900) * 0.02 + (car.boosting ? 22 : 0),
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
      if (!this.effect('crash_thud', 0.32)) this.tone(88, 30, 0.12, 0.1)
      this.lastImpact = now
    }
    const boosting = driving && car.boosting
    if (audible && boosting && !this.wasBoosting) this.effect('nitro_boost', 0.23)
    this.wasBoosting = boosting
    // Drifting refilled the turbo past what one shot needs.
    const ready = car.energy >= 25
    if (driving && audible && ready && !this.turboReady) this.cue('turbo')
    this.turboReady = driving ? ready : true
  }
}
