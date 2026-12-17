// One cloud of dots behind the whole app. The same dots are the Earth (Overview) and
// the core (Alerts), so moving between screens is one continuous movement.
import * as T from 'three'
import LAND from './land.js'
import { hovered } from './hovered.js'

const TAU = Math.PI * 2
const RAD = TAU / 360
const FOV = 32
const DIST = 6.2
const TALL = 2 * Math.tan((FOV * RAD) / 2) * DIST // world height of the window at the centre
const GREY = '#8b9297'
const SEV_COLOR = { critical: '#f2323f', high: '#ff7a1a', medium: '#f0b90b', low: GREY }
const HEIGHT = { critical: 0.52, high: 0.4, medium: 0.29, low: 0.18 }
const THEMES = {
  dark: { ink: '#e4e9eb', ball: '#15181a', rim: 0.7 },
  light: { ink: '#17191b', ball: '#ffffff', rim: 0.28 }
}

const onGlobe = ([lat, lon], r = 1) =>
  new T.Vector3(
    Math.cos(lat * RAD) * Math.sin(lon * RAD),
    Math.sin(lat * RAD),
    Math.cos(lat * RAD) * Math.cos(lon * RAD)
  ).multiplyScalar(r)

const spiral = (i, n) => {
  const y = 1 - (2 * (i + 0.5)) / n
  const r = Math.sqrt(1 - y * y)
  return [Math.cos(i * 2.399963) * r, y, Math.sin(i * 2.399963) * r]
}

function landDots(n) {
  const bits = Uint8Array.from(atob(LAND), (c) => c.charCodeAt(0))
  const dots = []
  for (let i = 0; i < n; i++) {
    const p = spiral(i, n)
    const x = Math.min(719, Math.floor((Math.atan2(p[0], p[2]) / RAD + 180) * 2))
    const y = Math.min(359, Math.floor((90 - Math.asin(p[1]) / RAD) * 2))
    if ((bits[y * 90 + (x >> 3)] >> (7 - (x & 7))) & 1) dots.push(p)
  }
  return dots
}

// the core breathes; the same function runs on the graphics card and here, for the pins
const WOBBLE = `float wobble(vec3 p,float t){return .085*(sin(p.x*3.1+t)*cos(p.y*3.7-t*.8)+sin(p.z*4.3+t*.6+p.y*2.));}`
const wobble = (p, t) =>
  0.085 *
  (Math.sin(p.x * 3.1 + t) * Math.cos(p.y * 3.7 - t * 0.8) +
    Math.sin(p.z * 4.3 + t * 0.6 + p.y * 2))

const OUT = '\n#include <colorspace_fragment>\n'
const wrap = (a) => a - TAU * Math.round(a / TAU)

export class Stage {
  constructor(canvas, { line, tip, onPick, still }) {
    Object.assign(this, { canvas, line, tip, onPick, still })
    this.gl = new T.WebGLRenderer({ canvas, antialias: true, alpha: true })
    this.scene = new T.Scene()
    this.cam = new T.PerspectiveCamera(FOV, 1, 0.1, 50)
    this.cam.position.z = DIST
    this.body = new T.Group()
    this.scene.add(this.body)
    this.view = { name: 'none' }
    this.alerts = []
    this.pins = []
    this.centre = [30, 20]
    this.now = { s: 1, x: 0, y: 0, yaw: -1, pitch: 0, g: 0 }
    this.spin = 0 // how far the user has turned it
    this.tilt = 0
    this.push = 0 // the turn left over when the user lets go
    this.scroll = 0
    this.lift = 0
    this.settle = 0
    this.mouse = { x: 0, y: 0 }
    this.fresh = true
    this.#dots()
    this.#ball()
    this.pinLayer = new T.Group()
    this.marker = this.#pin('#fff')
    this.body.add(this.pinLayer, this.marker)

    this.abort = new AbortController()
    const on = (name, fn) => window.addEventListener(name, fn, { signal: this.abort.signal })
    on('resize', () => this.#size())
    on('pointermove', (e) => this.#move(e))
    on('pointerdown', (e) => {
      const free = e.target.closest?.('[data-stage]') && !e.target.closest('button, a')
      if (e.button !== 0 || !free) return
      this.drag = { x: e.clientX, y: e.clientY, at: e.timeStamp, moved: 0 }
      this.push = 0
    })
    on('pointerup', (e) => {
      if (this.drag && e.timeStamp - this.drag.at > 60) this.push = 0 // held still first
      if (this.drag && this.drag.moved < 4 && this.near) this.onPick(this.near.id)
      this.#drop()
    })
    // the pointer can be lost without a release: another window, or a system gesture
    on('pointercancel', () => this.#drop())
    on('blur', () => this.#drop())
    document.documentElement.addEventListener('pointerleave', () => this.#point(null), {
      signal: this.abort.signal
    })
    this.#size()
    const loop = (ms) => {
      this.raf = requestAnimationFrame(loop)
      this.#frame(ms)
    }
    this.raf = requestAnimationFrame(loop)
  }

  dispose() {
    this.#point(null)
    this.#drop()
    cancelAnimationFrame(this.raf)
    this.abort.abort()
    this.#free(this.scene)
    this.gl.dispose()
  }

  #free(root) {
    root.traverse((o) => {
      o.geometry?.dispose()
      o.material?.dispose()
    })
  }

  #dots() {
    const land = landDots(62000)
    const n = (this.count = land.length)
    const sphere = new Float32Array(n * 3)
    const earth = new Float32Array(n * 3)
    const seed = new Float32Array(n)
    for (let i = 0; i < n; i++) {
      sphere.set(spiral(i, n), i * 3)
      earth.set(land[i], i * 3)
      seed[i] = Math.random()
    }
    const geo = (this.geo = new T.BufferGeometry())
    const add = (name, array, size) => geo.setAttribute(name, new T.BufferAttribute(array, size))
    add('position', sphere, 3)
    add('earth', earth, 3)
    add('seed', seed, 1)
    add('spike', new Float32Array(n * 4), 4) // tint and height of the alert under this dot
    add('warm', new Float32Array(n), 1)
    this.goal = { spike: new Float32Array(n * 4), warm: new Float32Array(n) }
    this.u = {
      t: { value: 0 },
      globe: { value: 0 },
      px: { value: 1 },
      ink: { value: new T.Color() },
      pick: { value: new T.Vector3(0, 0, 1) },
      lift: { value: 0 }
    }
    const points = new T.Points(
      geo,
      new T.ShaderMaterial({
        uniforms: this.u,
        transparent: true,
        depthWrite: false,
        vertexShader: `attribute vec3 earth;attribute vec4 spike;attribute float seed,warm;
uniform float t,globe,px,lift;uniform vec3 ink,pick;varying vec4 v;${WOBBLE}
void main(){float c=1.-globe;
float up=spike.w*(1.+lift*(1.-smoothstep(0.,.06,1.-dot(position,pick))));
vec3 p=position*(1.+wobble(position,t)+up)*c+earth*globe;
float w=warm*c;vec4 m=modelViewMatrix*vec4(p,1.);
float face=smoothstep(-.9,.75,normalize(normalMatrix*normalize(p)).z);
v=vec4(mix(ink,spike.rgb,w),mix(.1+.9*face,1.,w)*(.55+.45*seed));
gl_Position=projectionMatrix*m;
gl_PointSize=px*(.75+.6*seed)*(1.+w*.7)*mix(.55+.65*face,.9,globe)*${DIST}/-m.z;}`,
        fragmentShader: `varying vec4 v;void main(){float d=length(gl_PointCoord-.5);gl_FragColor=vec4(v.rgb,v.a*(1.-smoothstep(.4,.5,d)));${OUT}}`
      })
    )
    points.frustumCulled = false
    this.body.add(points)
  }

  /** The solid Earth under the dots, so the far side stays hidden. */
  #ball() {
    this.ball = new T.Mesh(
      new T.SphereGeometry(0.985, 96, 64),
      new T.ShaderMaterial({
        transparent: true,
        uniforms: {
          ball: { value: new T.Color() },
          ink: this.u.ink,
          globe: this.u.globe,
          rim: { value: 0.5 }
        },
        vertexShader: `varying vec3 n,e;void main(){vec4 m=modelViewMatrix*vec4(position,1.);n=normalMatrix*normal;e=-m.xyz;gl_Position=projectionMatrix*m;}`,
        fragmentShader: `uniform vec3 ball,ink;uniform float globe,rim;varying vec3 n,e;void main(){float f=pow(1.-max(dot(normalize(n),normalize(e)),0.),3.2);gl_FragColor=vec4(mix(ball,ink,f*rim),globe);${OUT}}`
      })
    )
    this.ball.renderOrder = -1
    this.body.add(this.ball)
  }

  #pin(color) {
    const pin = new T.Group()
    const ring = new T.MeshBasicMaterial({ color, transparent: true, side: 2, depthWrite: false })
    pin.add(
      new T.Mesh(new T.SphereGeometry(1, 20, 14), new T.MeshBasicMaterial({ color })),
      new T.Mesh(new T.RingGeometry(0.88, 1, 48), ring)
    )
    return pin
  }

  #arc(from, to, color) {
    const a = onGlobe(from)
    const b = onGlobe(to)
    const angle = Math.max(0.001, a.angleTo(b))
    const path = Array.from({ length: 49 }, (_, j) => {
      const k = j / 48
      return a
        .clone()
        .multiplyScalar(Math.sin((1 - k) * angle))
        .addScaledVector(b, Math.sin(k * angle))
        .normalize()
        .multiplyScalar(1.004 + Math.sin(k * Math.PI) * Math.min(0.14, angle * 0.2))
    })
    return new T.Mesh(
      new T.TubeGeometry(new T.CatmullRomCurve3(path), 96, 0.0026, 8),
      new T.ShaderMaterial({
        transparent: true,
        uniforms: { c: { value: new T.Color(color) }, t: this.u.t, globe: this.u.globe },
        vertexShader: `varying float u;void main(){u=uv.x;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
        fragmentShader: `uniform vec3 c;uniform float t,globe;varying float u;void main(){float h=fract(t*.32)*1.5-u;gl_FragColor=vec4(c,(.38+.62*(h>0.?exp(-h*7.):0.))*globe);${OUT}}`
      })
    )
  }

  setTheme(name) {
    const theme = THEMES[name]
    this.u.ink.value.set(theme.ink)
    this.ball.material.uniforms.ball.value.set(theme.ball)
    this.ball.material.uniforms.rim.value = theme.rim
  }

  /**
   * Every alert becomes a spike on the core. Going round is time within the file, up and
   * down is the rule, height is severity; a resolved alert sinks to a small grey bump.
   */
  setAlerts(alerts) {
    const first = Math.min(...alerts.map((a) => a.firstT))
    const span = Math.max(...alerts.map((a) => a.firstT)) - first || 1
    const sharp = alerts.length > 24 ? 240 : 95
    this.alerts = alerts.slice(0, 200).map((a) => {
      const dir = onGlobe([
        (4.5 - Number(a.ruleId.slice(1))) * 11,
        ((a.firstT - first) / span) * 330
      ])
      const open = a.status !== 'resolved'
      return { ...a, dir, open, up: open ? HEIGHT[a.severity] : 0.07 }
    })
    const at = this.geo.attributes.position.array
    const { spike, warm } = this.goal
    const color = new T.Color()
    spike.fill(0)
    warm.fill(0)
    for (const a of this.alerts) {
      color.set(SEV_COLOR[a.severity])
      for (let i = 0; i < this.count; i++) {
        const off = 1 - (at[i * 3] * a.dir.x + at[i * 3 + 1] * a.dir.y + at[i * 3 + 2] * a.dir.z)
        if (off > 0.09) continue
        const up = Math.exp(-off * sharp) * a.up
        if (up <= spike[i * 4 + 3]) continue
        spike.set([color.r, color.g, color.b, up], i * 4)
        warm[i] = a.open ? T.MathUtils.smoothstep(Math.exp(-off * sharp * 0.44), 0.12, 0.6) : 0
      }
    }
    this.settle = 1.2
  }

  /** Alerts with a known place, joined to the user's usual place when that is elsewhere. */
  setPlaces(spots, places) {
    this.#free(this.pinLayer)
    this.pinLayer.clear()
    const used = {}
    this.pins = spots.flatMap((spot) => {
      const alert = this.alerts.find((a) => a.id === spot.id)
      if (!alert?.open) return []
      const color = SEV_COLOR[alert.severity]
      // several alerts in one city stand side by side
      const n = (used[spot.name] = (used[spot.name] ?? -1) + 1)
      const at = [
        spot.at[0] + Math.cos(n * 2.4) * 1.3 * Math.sqrt(n),
        spot.at[1] + Math.sin(n * 2.4) * 1.3 * Math.sqrt(n)
      ]
      const pin = this.#pin(color)
      pin.position.copy(onGlobe(at, 1.006))
      pin.quaternion.setFromUnitVectors(new T.Vector3(0, 0, 1), onGlobe(at))
      this.pinLayer.add(pin)
      if (spot.usual) this.pinLayer.add(this.#arc(at, spot.usual.at, color))
      return [{ alert, pin, at }]
    })
    const ends = spots.length
      ? spots.flatMap((s) => [s.at, s.usual?.at ?? s.at])
      : places.map((p) => p.at)
    const middle = ends.reduce((sum, p) => sum.add(onGlobe(p)), new T.Vector3()).normalize()
    this.centre = ends.length
      ? [Math.asin(middle.y) / RAD, Math.atan2(middle.x, middle.z) / RAD]
      : [30, 20]
  }

  /** `name`: horizon, side or none. `globe`: show the Earth. `pick`: the alert in focus. */
  setView(view) {
    const was = this.view
    this.view = view
    if (view.pick !== was.pick || view.name !== was.name) {
      this.spin = this.tilt = this.push = 0
      this.lift = 0
    }
    if (was.name === 'none') this.fresh = true
    this.#point(null)
    const a = this.alerts.find((x) => x.id === view.pick)
    if (a) this.u.pick.value.copy(a.dir)
  }

  setScroll(px) {
    this.#point(null)
    this.scroll = px
  }

  #size() {
    this.w = window.innerWidth
    this.h = window.innerHeight
    this.ratio = Math.min(window.devicePixelRatio, 2)
    this.gl.setPixelRatio(this.ratio)
    this.gl.setSize(this.w, this.h, false)
    this.cam.aspect = this.w / this.h
    this.cam.updateProjectionMatrix()
  }

  #move(e) {
    this.mouse.x = (e.clientX / this.w) * 2 - 1
    this.mouse.y = (e.clientY / this.h) * 2 - 1
    if (this.drag && !e.buttons) this.#drop()
    if (this.drag) {
      const dx = e.clientX - this.drag.x
      const dy = e.clientY - this.drag.y
      const rate = this.view.name === 'horizon' ? 0.0025 : 0.007
      this.spin += dx * rate
      // turning speed, per second, so a flick carries on a little
      const gap = Math.max(4, e.timeStamp - this.drag.at)
      this.push = T.MathUtils.clamp((dx * rate * 1000) / gap, -2, 2)
      this.drag.at = e.timeStamp
      this.tilt = T.MathUtils.clamp(this.tilt + dy * rate * 0.6, -0.45, 0.45)
      this.drag.x = e.clientX
      this.drag.y = e.clientY
      this.drag.moved += Math.abs(dx) + Math.abs(dy)
      if (this.drag.moved >= 4) {
        this.#point(null)
        document.documentElement.toggleAttribute('data-dragging', true)
      }
      return
    }
    const over = e.target.closest?.('[data-stage]') && !e.target.closest('button, a')
    this.#point(over ? this.#nearest(e.clientX, e.clientY) : null, e)
  }

  #drop() {
    if (this.drag?.moved >= 4) hovered.pause()
    this.drag = null
    document.documentElement.removeAttribute('data-dragging')
  }

  /** Names the alert under the pointer, or hides the label. */
  #point(alert, e) {
    this.near = alert
    document.documentElement.toggleAttribute('data-on-pin', !!alert)
    this.tip.hidden = !alert
    if (!alert) return
    this.tip.textContent = alert.title
    const x = Math.min(e.clientX + 16, this.w - 270)
    const y = Math.min(e.clientY + 14, this.h - 70)
    this.tip.style.translate = `${x}px ${y}px`
  }

  #screen(p) {
    const q = p.clone().applyMatrix4(this.body.matrixWorld)
    const front = q.z > this.body.position.z - 0.1 * this.now.s
    q.project(this.cam)
    return { x: ((q.x + 1) / 2) * this.w, y: ((1 - q.y) / 2) * this.h, front }
  }

  #tipOf(a, lift = 0) {
    return a.dir.clone().multiplyScalar(1.02 + wobble(a.dir, this.u.t.value) + a.up * (1 + lift))
  }

  #nearest(x, y) {
    const spots =
      this.now.g > 0.5
        ? this.pins.map((p) => [p.alert, p.pin.position])
        : this.alerts.map((a) => [a, this.#tipOf(a)])
    let best = null
    let gap = 26
    for (const [alert, p] of spots) {
      const s = this.#screen(p)
      const d = Math.hypot(s.x - x, s.y - y)
      if (s.front && d < gap) [best, gap] = [alert, d]
    }
    return best
  }

  /** Where the body should be for the current view. */
  #target(t) {
    const { name, globe, pick } = this.view
    const wide = this.w / this.h
    const sway = this.still ? 0 : Math.sin(t * 0.1)
    if (name === 'side') {
      // the space right of the detail panel
      const room = Math.max(280, this.w - (this.panel?.right ?? this.w * 0.7))
      const out = {
        s: ((Math.min(room, this.h) * 0.34) / this.h) * TALL,
        x: ((this.w - room / 2) / this.w - 0.5) * TALL * wide,
        y: -0.05,
        g: 0
      }
      const a = this.alerts.find((q) => q.id === pick)
      if (!a) return { ...out, yaw: sway, pitch: 0.1 }
      // turn until the chosen spike points at the reader and towards the panel
      const around = Math.hypot(a.dir.x, a.dir.z)
      const yaw = Math.asin(Math.max(-1, -0.7 / around)) - Math.atan2(a.dir.x, a.dir.z)
      const depth = Math.sqrt(Math.max(0, 0.51 - a.dir.y ** 2))
      const pitch = Math.atan2(a.dir.y, depth) - Math.atan2(0.5, 0.51)
      return { ...out, yaw: yaw + sway * 0.06, pitch }
    }
    const s = 2.5 * Math.min(1, wide / 1.45)
    const out = { s, x: 0, y: (this.alerts.length ? 0.5 : 0.2) - s, g: globe ? 1 : 0 }
    if (!globe) {
      // no places in this log: the core stands in for the Earth, with room for its spikes
      const core = this.alerts.length ? { ...out, s: s * 0.72, y: 0.12 - s * 0.72 } : out
      const a = this.alerts.find((q) => q.id === pick)
      if (a) return { ...core, yaw: -Math.atan2(a.dir.x, a.dir.z), pitch: Math.asin(a.dir.y) - 0.8 }
      return { ...core, yaw: this.still ? 0 : t * 0.03, pitch: 0.5 }
    }
    const spot = this.pins.find((p) => p.alert.id === pick)?.at
    const [lat, lon] = spot ?? this.centre
    return {
      ...out,
      yaw: -lon * RAD + (spot ? 0 : sway * 0.12),
      pitch: (lat - (spot ? 50 : 57)) * RAD
    }
  }

  #frame(ms) {
    const dt = Math.min(0.05, (ms - (this.last ?? ms)) / 1000)
    this.last = ms
    // nothing is drawn while another screen, or the page below the Earth, covers it
    const hidden = this.view.name === 'none' || this.scroll > this.h * 0.95
    this.canvas.style.visibility = hidden ? 'hidden' : ''
    if (hidden) {
      this.line.style.opacity = 0
      return
    }
    const t = this.still ? 4 : ms / 1000
    const ease = this.still ? 1 : 1 - Math.exp(-dt * 4.2)
    const side = this.view.name === 'side'
    this.panel = side ? document.querySelector('.alerts-detail')?.getBoundingClientRect() : null

    const to = this.#target(t)
    if (!this.drag && !this.still) {
      this.spin += this.push * dt
      this.push *= Math.exp(-dt * 5)
    }
    to.yaw += this.spin
    to.pitch += this.tilt
    if (!this.still) {
      to.yaw += this.mouse.x * 0.05
      to.pitch += this.mouse.y * 0.04
    }
    const now = this.now
    if (this.fresh) {
      // on first sight it rises into place, rather than flying in from another screen
      Object.assign(now, to)
      if (!this.still) {
        now.y -= 0.5
        now.yaw -= 0.9
      }
      this.size = null
      this.fresh = false
    }
    to.yaw = now.yaw + wrap(to.yaw - now.yaw)
    for (const key in to) now[key] += (to[key] - now[key]) * ease
    if (this.settle > 0) this.#relax(this.still ? 1 : 1 - Math.exp(-dt * 6), dt)

    this.lift += ((side ? 0.3 : 0) - this.lift) * ease
    const size = side ? 0.8 : 1.5
    this.size = (this.size ?? size) + (size - (this.size ?? size)) * ease
    this.u.lift.value = this.lift
    this.u.t.value = t
    this.u.globe.value = now.g
    this.u.px.value = (this.h / 300) * this.ratio * this.size
    this.body.scale.setScalar(now.s)
    this.body.position.set(now.x, now.y + (this.scroll / this.h) * TALL, 0)
    this.body.rotation.set(now.pitch, now.yaw, 0)
    this.body.updateMatrixWorld()
    this.ball.visible = this.pinLayer.visible = now.g > 0.03
    this.#drawPins(t)
    this.gl.render(this.scene, this.cam)
  }

  /** Spikes grow and sink towards their new heights. */
  #relax(k, dt) {
    this.settle = this.still ? 0 : this.settle - dt
    for (const name of ['spike', 'warm']) {
      const a = this.geo.attributes[name]
      const goal = this.goal[name]
      for (let i = 0; i < goal.length; i++) a.array[i] += (goal[i] - a.array[i]) * k
      a.needsUpdate = true
    }
  }

  #drawPins(t) {
    const { name, pick } = this.view
    const beat = (i) => (this.still ? 0.5 : (t * 0.55 + i * 0.17) % 1)
    this.pins.forEach(({ alert, pin }, i) => {
      const on = alert.id === pick
      const w = beat(i)
      pin.children[0].scale.setScalar(on ? 0.013 : 0.0085)
      pin.children[1].scale.setScalar(0.012 + w * (on ? 0.08 : 0.032))
      pin.children[1].material.opacity = (1 - w) * this.now.g
    })

    // a dot on the chosen spike, tied to its details by a line
    const a = this.alerts.find((q) => q.id === pick)
    const show = name === 'side' && !!a && !!this.panel && this.now.g < 0.4
    this.marker.visible = show
    if (!show) {
      this.line.style.opacity = 0
      return
    }
    const color = a.open ? SEV_COLOR[a.severity] : GREY
    const p = this.#tipOf(a, this.lift)
    const w = beat(0)
    const [dot, ring] = this.marker.children
    this.marker.position.copy(p)
    this.marker.quaternion.copy(this.body.quaternion).invert()
    dot.scale.setScalar(0.035)
    ring.scale.setScalar(0.04 + w * 0.13)
    dot.material.color.set(color)
    ring.material.color.set(color)
    ring.material.opacity = 1 - w
    const s = this.#screen(p)
    const { right, top } = this.panel
    const y = top + 62
    this.line.setAttribute('points', `${right},${y} ${right + 22},${y} ${s.x},${s.y}`)
    this.line.setAttribute('stroke', color)
    this.line.style.opacity = s.x > right + 24 ? 1 : 0
  }
}
