import * as T from 'three'
import { t } from './i18n'
import { dfIcon } from './ui/dfIcons'

const clamp = T.MathUtils.clamp
/** Phone layouts (same queries as gameShell.css): the car only turns. */
const phoneQuery =
  typeof matchMedia === 'function'
    ? matchMedia('(orientation: portrait) and (max-width: 1199px), (orientation: landscape) and (max-height: 500px)')
    : undefined
const phoneView = () => phoneQuery?.matches ?? false
/** Camera preset per screen shape (V4.2). Desktop keeps the page presets. */
export type ViewLayout = 'desktop' | 'portrait' | 'landscape'
export const phonePresets: Record<Exclude<ViewLayout, 'desktop'>, { distance: number; pitch: number; fill: number }> = {
  // Wide, low band under the header: low camera, the car fills its height.
  portrait: { distance: 10.5, pitch: 0.17, fill: 0.92 },
  // Tall side panel of a phone on its side: the width is the limit.
  landscape: { distance: 10.5, pitch: 0.24, fill: 0.94 },
}
const layoutNow = (): ViewLayout =>
  !phoneView() ? 'desktop' : matchMedia('(orientation: portrait)').matches ? 'portrait' : 'landscape'
/** The car's turning circle and its height range above the turntable, m. */
export interface CarBox {
  radius: number
  low: number
  high: number
}
/**
 * Focal length in canvas pixels that keeps the whole car inside a w×h region
 * at every turntable angle. The car is bounded by the cylinder it sweeps, so
 * the framing does not pulse while it spins. The camera aims at the
 * cylinder's centre from `distance`, `pitch` radians up.
 */
export function frameFocal(box: CarBox, w: number, h: number, distance: number, pitch: number, fill: number) {
  const half = (box.high - box.low) / 2,
    sin = Math.sin(pitch),
    cos = Math.cos(pitch)
  let x = 0,
    y = 0
  for (let i = 0; i < 32; i++) {
    const a = (i / 32) * Math.PI * 2,
      side = Math.cos(a) * box.radius,
      front = Math.sin(a) * box.radius
    for (const up of [-half, half]) {
      const depth = distance - (front * cos + up * sin)
      x = Math.max(x, Math.abs(side) / depth)
      y = Math.max(y, Math.abs(up * cos - front * sin) / depth)
    }
  }
  return Math.min((w * fill) / 2 / x, (h * fill) / 2 / y)
}
export class GarageViewer {
  readonly camera = new T.PerspectiveCamera(38, 1, 0.08, 70)
  private region?: HTMLElement
  private canvas?: HTMLCanvasElement
  private readonly contacts = new Map<number, [number, number]>()
  private yaw = 0.57
  private pitch = 0.25
  /** Default camera distance (the V4 garage frames the whole turntable). */
  base = 7.1
  private zoom = 7.1
  private focus = new T.Vector3(0, 0.75, 0)
  private spin = true
  private photo?: () => void
  private readonly height = new WeakMap<T.Object3D, number>()

  private presetPitch = 0.25
  private presetYaw = 0.57
  /**
   * Camera preset per page (V4.1): the garage frames the turntable, the shop
   * steps back for a wider three-quarter view. Same scene, same renderer.
   */
  preset(base: number, pitch: number, yaw: number) {
    if (this.base === base && this.presetPitch === pitch && this.presetYaw === yaw) return
    this.base = base
    this.presetPitch = pitch
    this.presetYaw = yaw
    this.reset(this.spin)
  }
  reset(spin = true) {
    this.yaw = this.presetYaw
    this.pitch = this.presetPitch
    this.zoom = this.base
    this.spin = spin
    this.focus.set(0, 0.75, 0)
  }
  angle(yaw: number, focus?: T.Vector3) {
    this.spin = false
    this.yaw = yaw
    this.focus.copy(focus ?? new T.Vector3(0, 0.75, 0))
  }
  attach(
    region: HTMLElement,
    canvas: HTMLCanvasElement,
    interactive: boolean,
    toggleLights?: () => boolean,
  ) {
    this.region = region
    this.canvas = canvas
    this.contacts.clear()
    if (!interactive) return
    region.tabIndex = 0
    region.setAttribute('aria-label', t('Vehicle preview'))
    const control = (label: string, action: () => void, kind = '') => {
      const b = document.createElement('button')
      b.type = 'button'
      b.textContent = t(label)
      b.setAttribute('aria-label', t(label))
      b.title = t(label)
      b.onclick = () => {
        action()
        sync()
      }
      if (kind) b.className = kind
      controls.append(b)
      // Only the first four view tools show; the rest stay hidden (the "More"
      // fold-out was removed 2026-12-14). Dragging still turns the car.
      b.dataset.more = ''
      return b
    }
    // Auto-rotate shows its state; any manual move stops it (2026-12-07).
    const sync = () => rotate?.setAttribute('aria-pressed', String(this.spin))
    const controls = document.createElement('div')
    controls.className = 'viewer-controls'
    region.append(controls)
    control('Front', () => this.angle(0))
    control('Side', () => this.angle(Math.PI / 2))
    control('Rear', () => this.angle(Math.PI))
    // Phones show only this key (phoneTidy.css); dragging turns the car.
    const rotate = control(
      'Rotate',
      () => {
        this.spin = !this.spin
      },
      'spin',
    )
    // Phones show the icon alone, desktops the word (gameShell.css).
    const word = document.createElement('span')
    word.textContent = t('Rotate')
    rotate.innerHTML = dfIcon('rotate')
    rotate.append(word)
    control('Zoom in', () => this.changeZoom(-0.7), 'zoom')
    control('Zoom out', () => this.changeZoom(0.7), 'zoom')
    control('Reset view', () => this.reset())
    if (toggleLights)
      control('Lights', () => {
        const enabled = toggleLights()
        controls.querySelector('[data-lights]')?.setAttribute('aria-pressed', String(enabled))
      })
    if (toggleLights) controls.lastElementChild?.setAttribute('data-lights', '')
    control('Photo', () => {
      this.spin = false
      this.photo = () => {
        const rect = region.getBoundingClientRect()
        const shot = document.createElement('canvas')
        const box = canvas.getBoundingClientRect(),
          sx = canvas.width / box.width,
          sy = canvas.height / box.height
        shot.width = Math.round(rect.width * sx)
        shot.height = Math.round(rect.height * sy)
        shot
          .getContext('2d')
          ?.drawImage(
            canvas,
            (rect.x - box.left) * sx,
            (rect.y - box.top) * sy,
            shot.width,
            shot.height,
            0,
            0,
            shot.width,
            shot.height,
          )
        shot.toBlob((blob) => {
          if (!blob) return
          const url = URL.createObjectURL(blob),
            link = document.createElement('a')
          link.href = url
          link.download = 'pixel-motor-mayhem.png'
          link.click()
          setTimeout(() => URL.revokeObjectURL(url), 1000)
        })
      }
    })
    // Showcase: hide the page panels so the car fills the screen.
    const showcase = control(
      'Showcase',
      () => {
        const on = document.body.classList.toggle('showcase')
        showcase.textContent = t(on ? 'Exit showcase' : 'Showcase')
      },
      'showcase-toggle',
    )
    sync()
    region.onpointerdown = (e) => {
      if ((e.target as Element).closest('button') || e.button !== 0) return
      region.setPointerCapture(e.pointerId)
      this.contacts.set(e.pointerId, [e.clientX, e.clientY])
    }
    region.onpointermove = (e) => {
      const start = this.contacts.get(e.pointerId)
      if (!start) return
      const next: [number, number] = [e.clientX, e.clientY]
      // A tap (or a page scroll that starts on the car) keeps the turntable
      // spinning; a real drag takes over and stops it.
      if (this.spin && Math.hypot(next[0] - start[0], next[1] - start[1]) > 4) {
        this.spin = false
        sync()
      } else if (this.spin) return
      // Phones turn the car left and right only: no tilt, no pinch zoom.
      const phone = phoneView()
      if (this.contacts.size === 2) {
        if (phone) return
        for (const [id, [x, y]] of this.contacts)
          if (id !== e.pointerId)
            this.changeZoom(
              (Math.hypot(x - start[0], y - start[1]) - Math.hypot(x - next[0], y - next[1])) *
                0.02,
            )
      } else {
        this.yaw -= (next[0] - start[0]) * 0.009
        if (!phone) this.pitch = clamp(this.pitch + (next[1] - start[1]) * 0.007, 0.06, 0.63)
      }
      this.contacts.set(e.pointerId, next)
    }
    const release = (e: PointerEvent) => this.contacts.delete(e.pointerId)
    region.onpointerup = release
    region.onpointercancel = release
    region.onlostpointercapture = release
    region.addEventListener(
      'wheel',
      (e) => {
        if (phoneView()) return
        e.preventDefault()
        this.changeZoom(clamp(e.deltaY * 0.003, -0.6, 0.6))
      },
      { passive: false },
    )
    region.onkeydown = (e) => {
      if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', '+', '-', '='].includes(e.key))
        return
      e.preventDefault()
      this.spin = false
      if (e.key === '+' || e.key === '=' || e.key === '-')
        this.changeZoom(e.key === '-' ? 0.45 : -0.45)
      else if (e.key === 'ArrowLeft' || e.key === 'ArrowRight')
        this.yaw += e.key === 'ArrowLeft' ? 0.21 : -0.21
      else this.pitch = clamp(this.pitch + (e.key === 'ArrowUp' ? 0.08 : -0.08), 0.06, 0.63)
    }
  }
  private changeZoom(delta: number) {
    this.spin = false
    this.zoom = clamp(this.zoom + delta, 4.7, Math.max(10, this.base + 3))
  }
  frame(stage: T.Group, root: T.Group, dt: number, reduced: boolean) {
    const rect = this.region?.isConnected ? this.region.getBoundingClientRect() : undefined
    // In canvas pixels: the canvas may start above / left of the window on
    // phones (full bleed into the safe-area edges, style.css #world).
    const box = this.canvas?.getBoundingClientRect() ?? { left: 0, top: 0, width: 0, height: 0 },
      w = box.width || innerWidth,
      h = box.height || innerHeight,
      rw = rect?.width ?? w,
      rh = rect?.height ?? h
    const centerX = rect ? rect.x - box.left + rw / 2 : w * 0.72
    const centerY = rect ? rect.y - box.top + rh * 0.45 : h * 0.53
    if (this.spin && !document.hidden && document.hasFocus() && !reduced)
      this.yaw += Math.min(dt, 50) * 0.00014
    root.position.copy(stage.position)
    root.position.y += 0.38
    root.position.z += 0.35
    root.rotation.y = this.yaw
    const layout = rect ? layoutNow() : 'desktop',
      camera = this.camera
    if (layout !== 'desktop' && rw > 0 && rh > 0) {
      // Phones: frame the car's own bounds in the preview region, whatever its
      // size; a resize or a turn of the phone only changes these numbers.
      const { distance, pitch, fill } = phonePresets[layout],
        car = this.bounds(root)
      const focal = frameFocal(car, rw, rh, distance, pitch, fill)
      const x = rect!.x - box.left + rw / 2,
        y = rect!.y - box.top + rh / 2
      camera.fov = T.MathUtils.radToDeg(2 * Math.atan(h / 2 / focal))
      camera.setViewOffset(w, h, w / 2 - x, h / 2 - y, w, h)
      const aim = root.position.clone()
      aim.y += (car.low + car.high) / 2
      camera.position.set(0, Math.sin(pitch), Math.cos(pitch)).multiplyScalar(distance).add(aim)
      camera.lookAt(aim)
      return camera
    }
    const fit = Math.min(rh, rw * 0.69)
    camera.fov = T.MathUtils.radToDeg(2 * Math.atan((0.33 * h) / Math.max(120, fit)))
    camera.setViewOffset(w, h, w / 2 - centerX, h / 2 - centerY, w, h)
    if (!this.height.has(root)) {
      const bounds = new T.Box3().setFromObject(root)
      this.height.set(root, bounds.max.y - bounds.min.y)
    }
    const height = this.height.get(root) ?? 1.45
    const aim = this.focus
      .clone()
      .applyAxisAngle(T.Object3D.DEFAULT_UP, this.yaw)
      .add(root.position)
    aim.y += Math.max(0, height - 1.45) * 0.28
    camera.position
      .copy(aim)
      .add(
        new T.Vector3(-0.37, Math.sin(this.pitch), Math.cos(this.pitch)).multiplyScalar(this.zoom),
      )
    camera.lookAt(aim)
    return camera
  }
  /** Half size of the visible body, measured unrotated; parts change it. */
  private bounds(root: T.Object3D) {
    const key = this.kitKey
    const hit = this.boxes.get(root)
    if (hit && hit.key === key) return hit.box
    const yaw = root.rotation.y
    root.rotation.y = 0
    root.updateMatrixWorld(true)
    const box = new T.Box3()
    const walk = (o: T.Object3D) => {
      if (!o.visible) return
      if (o instanceof T.Mesh) {
        if (!o.geometry.boundingBox) o.geometry.computeBoundingBox()
        box.union(new T.Box3().copy(o.geometry.boundingBox!).applyMatrix4(o.matrixWorld))
      }
      for (const child of o.children) walk(child)
    }
    walk(root)
    root.rotation.y = yaw
    root.updateMatrixWorld(true)
    const fit: CarBox = {
      radius: Math.hypot(
        Math.max(box.max.x - root.position.x, root.position.x - box.min.x),
        Math.max(box.max.z - root.position.z, root.position.z - box.min.z),
      ),
      low: box.min.y - root.position.y,
      high: box.max.y - root.position.y,
    }
    this.boxes.set(root, { key, box: fit })
    return fit
  }
  private readonly boxes = new WeakMap<T.Object3D, { key: string; box: CarBox }>()
  /** Fitted parts of the car on show: a new kit is measured again. */
  kitKey = ''
  afterRender() {
    this.photo?.()
    this.photo = undefined
  }
}
