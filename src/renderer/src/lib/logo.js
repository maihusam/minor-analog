// The Wave A: one letter in eight pieces, cut by four waves. Drawn on a 1024 grid.
// dotsToA() is the opening: scattered dots fly into the A, which becomes "Analog".
const TOP = 262
const BOTTOM = 762
const WAVE_Y = [392, 482, 574, 664]
const GAP = [18, 23, 28, 33]

const clamp = (v) => Math.min(1, Math.max(0, v))
const seg = (t, from, length) => clamp((t - from) / length)
const lerp = (a, b, k) => a + (b - a) * k
const easeInOut = (x) => (x < 0.5 ? 4 * x ** 3 : 1 - (-2 * x + 2) ** 3 / 2)
const easeOut = (x) => 1 - (1 - x) ** 4
const ripple = (t, from) => (t < from ? 0 : Math.exp((from - t) * 1.6) * Math.sin((t - from) * 6.2))
const random = (i) => {
  const s = Math.sin(i * 127.1 + 311.7) * 43758.5453
  return s - Math.floor(s)
}

// half the width of the letter, and of the space between its legs, at a height
const outer = (y) => 80 + 0.374 * (y - TOP)
const inner = (y) => Math.max(0, 0.338 * (y - 372))

const wave = (i, x, phase, height) =>
  WAVE_Y[i] +
  height *
    0.66 *
    (Math.sin((x / 1024) * Math.PI * 3 + i * 0.45 + phase) * 34 +
      Math.sin((x / 1024) * Math.PI * 5 + i * 0.7 + phase * 1.6) * 9)

/** One piece between two edges. side: -1 left leg, 1 right leg, 0 the full width. */
function piece(upper, lower, side) {
  const meet = (edge, half) => {
    let y = edge(512)
    for (let k = 0; k < 7; k++) y = edge(512 + half(y))
    return 512 + half(y)
  }
  const along = (edge, s) => {
    const a = meet(edge, side > 0 ? inner : (y) => -outer(y))
    const b = meet(edge, side < 0 ? (y) => -inner(y) : outer)
    const x = a + (b - a) * s
    return [x, edge(x)]
  }
  const steps = Array.from({ length: 27 }, (_, i) => i / 26)
  return [...steps.map((s) => along(upper, s)), ...steps.map((s) => along(lower, 1 - s))]
}

function wavePieces(phase = 0, height = 1) {
  const above = (i) => (x) => wave(i, x, phase, height) - GAP[i] / 2
  const below = (i) => (x) => wave(i, x, phase, height) + GAP[i] / 2
  return [
    piece(() => TOP, above(0), 0),
    piece(below(0), above(1), -1),
    piece(below(0), above(1), 1),
    piece(below(1), above(2), -1),
    piece(below(1), above(2), 1),
    piece(below(2), above(3), 0),
    piece(below(3), () => BOTTOM, -1),
    piece(below(3), () => BOTTOM, 1)
  ].map((points) => new Path2D('M' + points.map((p) => p.join(' ')).join('L') + 'Z'))
}

const STEP = 14.5
const COUNT = 2600
let dots = null

/** Every dot knows its place in the letter (to) and where it starts on the screen (x, y). */
function makeDots(ctx) {
  const letter = wavePieces()
  const places = []
  ctx.save()
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  for (let y = TOP; y <= BOTTOM; y += STEP)
    for (let x = 200; x <= 824; x += STEP)
      if (letter.some((p) => ctx.isPointInPath(p, x, y))) places.push([x, y])
  ctx.restore()
  const every = Math.floor(COUNT / places.length)
  for (let i = places.length - 1; i > 0; i--) {
    const j = Math.floor(random(i + 9) * (i + 1))
    ;[places[i], places[j]] = [places[j], places[i]]
  }
  let list = Array.from({ length: COUNT }, (_, i) => ({
    to: i % every === 0 && places.length ? places.pop() : null,
    r: random(i)
  }))
  for (const d of list) if (!d.to && places.length && d.r > 0.2) d.to = places.pop()
  list = list.filter((d) => d.to)

  // evenly spread, but not in rows; dots from the left mostly land on the left
  const starts = list
    .map((_, i) => ({
      x: -30 + 1660 * ((0.5 + i * 0.7548777) % 1) + (random(i + 2000) - 0.5) * 76,
      y: -30 + 960 * ((0.5 + i * 0.5698403) % 1) + (random(i + 7000) - 0.5) * 76,
      order: random(i + 5000) * 620
    }))
    .sort((a, b) => a.x + a.order - b.x - b.order)
  ;[...list]
    .sort((a, b) => a.to[0] - b.to[0])
    .forEach((d, i) => Object.assign(d, { x: starts[i].x, y: starts[i].y, near: random(i + 900) }))
  return list
}

/** Seconds until the whole name can be read. */
export const NAME_READY = 4.3

/**
 * Draws the opening at a moment in seconds. The picture is 1600 x 900 and is centred in the
 * canvas; the dots spread to fill whatever shape the canvas has.
 */
export function dotsToA(canvas, time, { color, font }) {
  const ctx = canvas.getContext('2d')
  dots ??= makeDots(ctx)
  const t = time + 2.45
  const { width, height } = canvas
  const unit = Math.min(width / 1600, height / 900)
  const wide = width / unit / 1600
  const tall = height / unit / 900
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  ctx.globalAlpha = 1
  ctx.clearRect(0, 0, width, height)
  ctx.setTransform(unit, 0, 0, unit, width / 2 - 800 * unit, height / 2 - 450 * unit)
  ctx.fillStyle = color

  const solid = seg(t, 4.2, 0.3)
  if (solid < 1) {
    const grow = 5.8 * seg(t, 3.95, 0.5)
    for (const d of dots) {
      const column = clamp(0.5 + (d.to[0] - 512) / 560)
      const k = easeInOut(seg(t, 2.75 + 0.65 * column + 0.18 * d.r, 0.85))
      const bend = Math.sin(k * Math.PI) * 70 * (d.r - 0.5)
      const shown = easeOut(seg(time, 0.16 * d.r, 0.24))
      const fromX = 800 + (d.x - 800) * wide + (d.near - 0.5) * time * 26
      const fromY = 450 + (d.y - 450) * tall - (0.3 + d.near) * time * 14
      const x = lerp(fromX, 800 + (d.to[0] - 512) * 0.94, k) + bend
      const y = lerp(fromY, 440 + (d.to[1] - 512) * 0.94, k) - bend * 0.7
      const alpha = shown * lerp(0.4 + 0.6 * d.near, 1, k) * (1 - solid * solid)
      if (alpha < 0.01) continue
      ctx.globalAlpha = alpha
      ctx.beginPath()
      ctx.arc(x, y, lerp((1.7 + 3.1 * d.near ** 2) * (0.4 + 0.6 * shown), 3.6 + grow, k), 0, 7)
      ctx.fill()
    }
  }
  if (solid <= 0) return

  // the A ripples, then moves left to make room for the rest of the name
  const go = easeInOut(seg(t, 5.35, 0.95))
  const scale = lerp(0.94, 0.43, go)
  const tallA = (BOTTOM - TOP) * scale
  const size = tallA / 0.686 // the capitals of Archivo are 0.686 of the font size
  ctx.fontStretch = 'normal'
  ctx.font = `800 ${size}px ${font}`
  ctx.letterSpacing = `${-size * 0.022}px`
  const rest = 'nalog'
  const left = [...rest].map((_, i) => ctx.measureText(rest.slice(0, i)).width)
  const restWidth = ctx.measureText(rest).width
  const half = outer(BOTTOM) * scale
  const space = size * 0.012
  const cx = lerp(800, 800 - (half * 2 + space + restWidth) / 2 + half, go)
  const cy = lerp(440, 450, go)

  const w = ripple(t, 4.45)
  const second = t > 5.3 ? Math.exp(-5 * (t - 5.9) ** 2) : 0
  ctx.globalAlpha = solid
  ctx.save()
  ctx.translate(cx, cy)
  ctx.scale(scale, scale)
  ctx.translate(-512, -512)
  for (const p of wavePieces(w * 1.5 + second * 0.9, 1 + 0.9 * Math.abs(w) + second * 0.9))
    ctx.fill(p)
  ctx.restore()

  const base = cy + (BOTTOM - 512) * scale
  const start = cx + half + space
  ;[...rest].forEach((letter, i) => {
    const k = easeOut(seg(t, 5.6 + i * 0.085, 0.75))
    if (k <= 0) return
    ctx.save()
    ctx.beginPath()
    ctx.rect(start - size * 0.02, base - tallA * 1.35, restWidth + 60, tallA * 1.35 + size * 0.26)
    ctx.clip()
    ctx.globalAlpha = Math.min(1, k * 1.6)
    ctx.fillText(letter, start + left[i] - (1 - k) * 40, base + (1 - k) * tallA * 0.75)
    ctx.restore()
  })
  ctx.globalAlpha = 1
}
