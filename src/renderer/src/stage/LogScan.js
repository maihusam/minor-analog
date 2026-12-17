// A case being made. A field of dots settles on the letters of real log lines, a
// scan turns them into text, the page tilts into a wall, and the suspicious lines light up.
const TAU = Math.PI * 2
const FONT = 'Consolas, ui-monospace, monospace'
const DOTS = 12600
const PITCH = 36 // height of a row, before scaling
const PAD = 12 // left padding of a row, as in the stylesheet
const ROWS = 46
const FROM = 13 // the rows the dots spell out
const TO = 31
const MIDDLE = ((FROM + TO) / 2) * PITCH
// where the found lines go, the most severe first and in the middle
const SPOTS = [20, 17, 24, 15, 22, 13, 26, 19, 28]
const LONG = 330 // characters that reach past the window once the page is tilted
const SIDE = 34 // space left and right of the rows while they are checked
const LABEL = { critical: 'Critical', high: 'High', medium: 'Medium', low: 'Low' }

const near = (rate, dt) => 1 - Math.exp(-dt * rate)

export class LogScan {
  constructor(box, canvas, sheet, { still, welcomed }) {
    Object.assign(this, { box, canvas, sheet, still, welcomed })
    this.g = canvas.getContext('2d')
    this.seed = Array.from({ length: DOTS }, Math.random)
    this.depth = Array.from({ length: DOTS }, Math.random)
    this.text = []
    this.spell = null // where each dot sits among the letters
    this.step = 0
    this.since = performance.now()
    this.drift = 0
    this.found = null
    this.rows = Array.from({ length: ROWS }, (_, i) => this.#row(i))
    sheet.replaceChildren(...this.rows.map((r) => r.el))
    this.resize = new ResizeObserver(() => this.#size())
    this.resize.observe(box)
    this.#size()
    this.#start()
    const loop = (ms) => {
      this.raf = requestAnimationFrame(loop)
      this.#frame(ms)
    }
    this.raf = requestAnimationFrame(loop)
  }

  dispose() {
    cancelAnimationFrame(this.raf)
    this.resize.disconnect()
  }

  #row(i) {
    const el = document.createElement('div')
    el.className = 'scan-row'
    el.style.top = `${i * PITCH}px`
    const [tag, line, more] = ['scan-tag', 'scan-line', 'scan-more'].map((name) => {
      const span = document.createElement('span')
      span.className = name
      return span
    })
    el.append(tag, line, more)
    return { el, tag, line, more, hit: null }
  }

  /** 0 reading, 1 checking, 2 rules, 3 saving, 4 done. */
  setStep(step) {
    if (step === this.step) return
    this.step = step
    this.since = performance.now()
  }

  setLines(lines) {
    if (!lines?.length || this.text.length) return
    let next = 0
    this.text = this.rows.map(() => {
      let row = lines[next++ % lines.length]
      while (row.length < LONG) row += `    ${lines[next++ % lines.length]}`
      return row
    })
    this.#write()
  }

  setFound(found) {
    if (!found || this.found) return
    this.found = found
    this.foundAt = performance.now()
    found.lines.forEach((f, i) => {
      this.rows[SPOTS[i]].hit = f
    })
  }

  #size() {
    this.w = this.box.clientWidth
    this.h = this.box.clientHeight + 50 // measured with the top bar, as designed
    this.k = this.h / 690
    const ratio = Math.min(window.devicePixelRatio, 2)
    this.canvas.width = Math.round(this.w * ratio)
    this.canvas.height = Math.round((this.h - 50) * ratio)
    this.g.setTransform(ratio, 0, 0, ratio, 0, 0)
    this.cam = null
    if (this.text.length && this.step < 2) this.#write()
  }

  /** Cuts the rows to the window, then picks points on the letters for the dots. */
  #write() {
    const c = document.createElement('canvas')
    const x = c.getContext('2d', { willReadFrequently: true })
    x.font = `17px ${FONT}`
    const letter = x.measureText('0').width
    const fit = Math.floor((this.w - SIDE * 2) / (0.62 * this.k * letter))
    this.rows.forEach((r, i) => {
      r.line.textContent = this.text[i].slice(0, fit)
      r.more.textContent = this.text[i].slice(fit)
    })
    if (this.still) return
    c.width = Math.ceil(fit * letter) + PAD * 2
    c.height = PITCH
    const each = DOTS / (TO - FROM)
    this.spell = []
    for (let i = FROM; i < TO; i++) {
      x.clearRect(0, 0, c.width, PITCH)
      x.font = `17px ${FONT}`
      x.textBaseline = 'middle'
      x.fillText(this.text[i].slice(0, fit), PAD, PITCH / 2)
      const { data } = x.getImageData(0, 0, c.width, PITCH)
      const on = []
      for (let q = 3; q < data.length; q += 4) if (data[q] > 110) on.push((q - 3) / 4)
      for (let j = 0; j < each; j++) {
        const q = on[Math.floor(Math.random() * on.length)] ?? 0
        this.spell.push([q % c.width, i * PITCH + Math.floor(q / c.width), i])
      }
    }
  }

  /** The dots begin where the sphere of the welcome screen was, or rise out of nothing. */
  #start() {
    const tall = window.innerHeight
    this.dots = this.seed.map((s, i) => {
      const a = -Math.PI * this.depth[i]
      const r = Math.sqrt(s) * tall * 0.74
      return [
        this.w / 2 + Math.cos(a) * r,
        tall * 1.147 - 56 + Math.sin(a) * r,
        1,
        this.welcomed ? 0.45 : 0
      ]
    })
  }

  #aim() {
    const { w, h, k } = this
    const y = (part) => h * part - 50
    if (this.step < 2) {
      const s = 0.62 * k
      return { s, rx: 0, rz: 0, x: w / 2, y: y(0.592), cx: PAD + (w / 2 - SIDE) / s }
    }
    return { s: k, rx: 30, rz: -6, x: w / 2, y: y(0.66), cx: (w / 2 - 40) / k }
  }

  /** The same projection as the transform of the sheet, so dots and letters agree. */
  #project(px, py) {
    const c = this.cam
    const x = (px - c.cx) * c.s
    const y = (py - MIDDLE + this.drift) * c.s
    const rz = (c.rz * TAU) / 360
    const rx = (c.rx * TAU) / 360
    const a = x * Math.cos(rz) - y * Math.sin(rz)
    const b = x * Math.sin(rz) + y * Math.cos(rz)
    const far = 900 * this.k
    const p = far / (far - b * Math.sin(rx))
    return [c.x + a * p, c.y + b * Math.cos(rx) * p]
  }

  #frame(ms) {
    const dt = Math.min(0.05, Math.max(0, (ms - (this.last ?? ms)) / 1000))
    this.last = ms
    const age = Math.max(0, (ms - this.since) / 1000)
    const to = this.#aim()
    if (!this.cam || this.still) this.cam = to
    else
      for (const key in to)
        this.cam[key] += (to[key] - this.cam[key]) * near(this.step < 2 ? 9 : 3, dt)
    if (this.step >= 2 && !this.still) this.drift = Math.min(260, this.drift + dt * 14)

    const c = this.cam
    this.sheet.style.transform = `translate(${c.x}px,${c.y}px) perspective(${900 * this.k}px) rotateX(${c.rx}deg) rotateZ(${c.rz}deg) scale(${c.s}) translate(${-c.cx}px,${this.drift - MIDDLE}px)`

    const pass = FROM - 1 + (Math.max(0, age - 0.35) / 1.6) * (TO - FROM + 2)
    const scan = this.step === 1 ? (this.still ? 99 : pass) : this.step > 1 ? 99 : -9
    this.#letters(ms, age, scan)

    const { g } = this
    g.clearRect(0, 0, this.w, this.h)
    if (this.still || (this.step === 2 ? age > 1.4 : this.step > 2)) return
    if (this.frames === undefined || this.frames++ > 30) {
      this.ink = getComputedStyle(this.box).color
      this.frames = 0
    }
    g.fillStyle = this.ink
    this.#field(ms, dt, scan)
    // on a big file the scan keeps passing until every row has been checked
    if (this.step === 1) this.#beam(FROM + ((scan - FROM) % (TO - FROM + 2)))
  }

  #letters(ms, age, scan) {
    const { step } = this
    this.rows.forEach((r, i) => {
      const spelt = i >= FROM && i < TO
      let show = 0
      if (step === 1) show = spelt && scan > i + 0.5 ? 0.9 : 0
      else if (step === 2) show = 0.42 * (spelt ? 1 : Math.min(1, Math.max(0, (age - 0.35) / 0.6)))
      else if (step > 2) show = 0.24
      if (r.hit && !r.lit && step >= 2) {
        const wait = 0.75 + ((SPOTS.indexOf(i) * 4) % 9) * 0.15
        const since = Math.min(age, (ms - this.foundAt) / 1000 + 0.75)
        if (step > 2 || since > wait) {
          r.lit = true
          r.more.textContent = `    ${r.line.textContent}${r.more.textContent}`
          r.line.textContent = r.hit.text
          r.tag.textContent = LABEL[r.hit.severity]
          r.el.classList.add(`tone-${r.hit.severity}`)
          r.el.dataset.lit = 'bar'
        }
      }
      if (r.lit) {
        show = 1
        if (step > 2) r.el.dataset.lit = 'tag'
      }
      r.el.style.opacity = show
    })
    this.sheet.toggleAttribute('data-whole', step >= 2)
  }

  #field(ms, dt, scan) {
    const { g, w, h, step } = this
    const size = h * 0.262
    const [cos, sin] = [Math.cos(0.42), Math.sin(0.42)]
    const flow = step === 0 || !this.spell
    for (let i = 0; i < DOTS; i++) {
      const dot = this.dots[i]
      const s = this.seed[i]
      let x
      let y
      let r
      let ink
      if (flow) {
        let z = ((this.depth[i] * 5 + ms * 0.0011) % 5) - 2.5
        const px = (s - 0.5) * Math.max(8, (w / size) * 1.35)
        const py = -0.15 + 0.16 * Math.sin(px * 1.7 + ms * 0.0012) * Math.cos(z * 1.9 + ms * 0.0009)
        const up = py * cos - z * sin * 0.55
        z *= cos
        const p = 5 / (5 - z)
        x = w / 2 + px * size * p
        y = h * 0.585 - 50 - up * size * p
        r = (0.75 + 0.75 * this.depth[(i * 7) % DOTS]) * p
        ink = 0.25 + (0.65 * (z + 2.3)) / 4.6
      } else {
        const [px, py, row] = this.spell[i]
        ;[x, y] = this.#project(px, py)
        const past = scan - row
        r = 0.62 + 0.35 * s
        ink = step === 2 || past > 1.6 ? 0 : past > 0 ? 1 : 0.4
        if (step === 1 && past > 0 && past < 1.6) {
          y -= 3 * s
          r *= 1.7
        }
      }
      const k = near(3.6 + 6 * s, dt)
      // a dot carried back to the far edge of the field must not fly across it
      if (flow && Math.abs(y - dot[1]) > h * 0.3 && step === 0 && dot[3] < 0.95 && dot[4]) {
        dot[0] = x
        dot[1] = y
        dot[3] = 0
      }
      dot[0] += (x - dot[0]) * k
      dot[1] += (y - dot[1]) * k
      dot[2] += (r - dot[2]) * k
      dot[3] += (ink - dot[3]) * Math.min(1, dt * 8)
      if (flow && Math.abs(y - dot[1]) < 20) dot[4] = true // it has arrived
      if (dot[3] < 0.02) continue
      g.globalAlpha = Math.min(1, dot[3])
      if (dot[2] < 1.05) {
        const side = dot[2] * 1.8
        g.fillRect(dot[0] - side / 2, dot[1] - side / 2, side, side)
      } else {
        g.beginPath()
        g.arc(dot[0], dot[1], dot[2], 0, TAU)
        g.fill()
      }
    }
    g.globalAlpha = 1
  }

  #beam(row) {
    if (row < FROM || row > TO + 0.5) return
    const { g, w } = this
    const y = this.#project(0, row * PITCH)[1]
    const fade = g.createLinearGradient(0, 0, w, 0)
    fade.addColorStop(0, 'transparent')
    fade.addColorStop(0.1, this.ink)
    fade.addColorStop(0.9, this.ink)
    fade.addColorStop(1, 'transparent')
    g.globalAlpha = 0.75
    g.fillStyle = fade
    g.fillRect(0, y, w, 1.5)
    g.globalAlpha = 1
  }
}
