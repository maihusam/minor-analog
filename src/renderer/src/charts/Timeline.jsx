import { useEffect, useMemo, useRef, useState } from 'react'
import { Box, Flex, Text } from '@chakra-ui/react'
import { RULE_META } from '@shared/ruleMeta.js'
import {
  cv,
  fmtClock,
  fmtDay,
  fmtRange,
  fmtNum,
  fmtStamp,
  ruleName,
  sevColor,
  SEV
} from '../lib/format.js'

const LANES = RULE_META.map((r) => r.id)
const STEPS = [
  60e3,
  300e3,
  900e3,
  1800e3,
  3600e3,
  3 * 3600e3,
  6 * 3600e3,
  12 * 3600e3,
  86400e3,
  2 * 86400e3,
  7 * 86400e3
]
const DAY = 86400e3

const LAYOUT = {
  compact: { padL: 40, padR: 12, hist: 56, lane: 16, axis: 24, markMin: 6 },
  full: { padL: 176, padR: 20, hist: 128, lane: 28, axis: 30, markMin: 10 }
}

function useWidth(ref) {
  const [w, setW] = useState(0)
  useEffect(() => {
    if (!ref.current) return
    const ro = new ResizeObserver(([e]) => setW(Math.floor(e.contentRect.width)))
    ro.observe(ref.current)
    return () => ro.disconnect()
  }, [ref])
  return w
}

function makeTicks(from, to, innerW) {
  const span = Math.max(to - from, 1)
  const maxTicks = Math.max(2, Math.floor(innerW / 96))
  const step = STEPS.find((s) => span / s <= maxTicks) || STEPS[STEPS.length - 1]
  const ticks = []
  for (let t = Math.ceil(from / step) * step; t <= to; t += step) {
    ticks.push({
      t,
      label: step >= DAY || t % DAY === 0 ? fmtDay(t) : fmtClock(t),
      strong: t % DAY === 0
    })
  }
  return ticks
}

/**
 * Event volume on top, one lane per rule below it, incidents as shaded bands.
 * data: { from, to, bucketMs, buckets: [{t, n}], alerts: [...] }
 */
export function Timeline({ data, variant = 'full', selectedId, onSelect, onZoom }) {
  const L = LAYOUT[variant]
  const wrap = useRef(null)
  const width = useWidth(wrap)
  const [hover, setHover] = useState(null) // { x, t }
  const [tip, setTip] = useState(null) // { alert, x, y }
  const [drag, setDrag] = useState(null) // { x0, x1 }

  const geo = useMemo(() => {
    const from = data.from === data.to ? data.from - 30 * 60e3 : data.from
    const to = data.from === data.to ? data.to + 30 * 60e3 : data.to
    const innerW = Math.max(width - L.padL - L.padR, 10)
    const x = (t) => L.padL + ((Math.min(Math.max(t, from), to) - from) / (to - from)) * innerW
    const t = (px) => from + ((px - L.padL) / innerW) * (to - from)
    const top = 6
    const lanesTop = top + L.hist + 16
    const height = lanesTop + LANES.length * L.lane + L.axis
    const maxN = Math.max(1, ...data.buckets.map((b) => b.n))
    return {
      from,
      to,
      innerW,
      x,
      t,
      top,
      lanesTop,
      height,
      maxN,
      ticks: makeTicks(from, to, innerW)
    }
  }, [data, width, L])

  const incidents = useMemo(() => {
    const map = new Map()
    for (const a of data.alerts) {
      if (a.incident == null) continue
      const cur = map.get(a.incident) || { id: a.incident, a: a.firstT, b: a.lastT }
      cur.a = Math.min(cur.a, a.firstT)
      cur.b = Math.max(cur.b, a.lastT)
      map.set(a.incident, cur)
    }
    return [...map.values()]
  }, [data.alerts])

  const laneHasAlerts = useMemo(() => new Set(data.alerts.map((a) => a.ruleId)), [data.alerts])

  const local = (e) => {
    const r = wrap.current.getBoundingClientRect()
    return { x: e.clientX - r.left, y: e.clientY - r.top }
  }

  const onMove = (e) => {
    const { x } = local(e)
    if (x < L.padL || x > width - L.padR) {
      setHover(null)
      return
    }
    setHover({ x, t: geo.t(x) })
    if (drag) setDrag({ ...drag, x1: x })
  }

  const finishDrag = () => {
    if (drag && onZoom && Math.abs(drag.x1 - drag.x0) > 8) {
      const a = geo.t(Math.min(drag.x0, drag.x1))
      const b = geo.t(Math.max(drag.x0, drag.x1))
      onZoom(Math.round(a), Math.round(b))
    }
    setDrag(null)
  }

  const barW = Math.max(1, (data.bucketMs / (geo.to - geo.from)) * geo.innerW - 1)

  return (
    <Box ref={wrap} position="relative" w="100%" userSelect="none" style={{ height: geo.height }}>
      {width > 0 && (
        <svg
          width={width}
          height={geo.height}
          role="img"
          aria-label={`Timeline from ${fmtRange(geo.from, geo.to)} with ${data.alerts.length} alerts`}
          onMouseMove={onMove}
          onMouseLeave={() => {
            setHover(null)
            setTip(null)
            setDrag(null)
          }}
          onMouseDown={(e) => {
            if (!onZoom || e.button !== 0) return
            const { x } = local(e)
            if (x >= L.padL && x <= width - L.padR) setDrag({ x0: x, x1: x })
          }}
          onMouseUp={finishDrag}
          onDoubleClick={() => onZoom && onZoom(null)}
          style={{ display: 'block', cursor: onZoom ? 'crosshair' : 'default' }}
        >
          {/* incident bands */}
          {incidents.map((inc) => {
            const x1 = geo.x(inc.a) - 5
            const x2 = Math.max(geo.x(inc.b) + 5, x1 + 12)
            return (
              <g key={inc.id}>
                <rect
                  x={x1}
                  y={geo.top}
                  width={x2 - x1}
                  height={geo.height - geo.top - L.axis + 4}
                  fill={cv('accent.soft')}
                  stroke={cv('accent.solid')}
                  strokeOpacity="0.35"
                  strokeDasharray="3 3"
                />
                {variant === 'full' && (
                  <text
                    x={x1 + 4}
                    y={geo.top + 10}
                    fontFamily="var(--chakra-fonts-mono)"
                    fontSize="10"
                    letterSpacing="1"
                    fill={cv('accent.solid')}
                  >
                    INC {inc.id}
                  </text>
                )}
              </g>
            )
          })}

          {/* volume */}
          <g>
            {data.buckets.map((b) => {
              const h = Math.max(1.5, Math.sqrt(b.n / geo.maxN) * L.hist)
              return (
                <rect
                  key={b.t}
                  x={geo.x(b.t)}
                  y={geo.top + L.hist - h}
                  width={barW}
                  height={h}
                  fill={cv('lg.bar')}
                  rx="0.5"
                />
              )
            })}
            <line
              x1={L.padL}
              x2={width - L.padR}
              y1={geo.top + L.hist + 0.5}
              y2={geo.top + L.hist + 0.5}
              stroke={cv('lg.lineStrong')}
            />
            {variant === 'full' && (
              <text
                x={L.padL - 14}
                y={geo.top + 11}
                textAnchor="end"
                fontFamily="var(--chakra-fonts-mono)"
                fontSize="10"
                letterSpacing="1"
                fill={cv('fg.subtle')}
              >
                EVENTS
              </text>
            )}
            {variant === 'full' && (
              <text
                x={L.padL - 14}
                y={geo.top + 24}
                textAnchor="end"
                fontFamily="var(--chakra-fonts-body)"
                fontSize="11"
                fill={cv('fg.subtle')}
              >
                peak {fmtNum(geo.maxN)} / {bucketLabel(data.bucketMs)}
              </text>
            )}
          </g>

          {/* lanes */}
          {LANES.map((id, i) => {
            const y = geo.lanesTop + i * L.lane
            const on = laneHasAlerts.has(id)
            return (
              <g key={id}>
                {i % 2 === 0 && (
                  <rect
                    x={L.padL}
                    y={y}
                    width={geo.innerW}
                    height={L.lane}
                    fill={cv('lg.sunken')}
                    opacity="0.55"
                  />
                )}
                <text
                  x={variant === 'full' ? L.padL - 14 : L.padL - 8}
                  y={y + L.lane / 2 + 3.5}
                  textAnchor="end"
                  fontFamily="var(--chakra-fonts-mono)"
                  fontSize={variant === 'full' ? 11 : 9.5}
                  fill={on ? cv('fg') : cv('fg.subtle')}
                  fontWeight={on ? 600 : 400}
                >
                  {variant === 'full' ? `${shortName(id)}  ${id}` : id}
                </text>
              </g>
            )
          })}

          {/* axis */}
          <g>
            {geo.ticks.map((tk) => {
              const x = geo.x(tk.t)
              return (
                <g key={tk.t}>
                  <line
                    x1={x}
                    x2={x}
                    y1={geo.top}
                    y2={geo.height - L.axis + 4}
                    stroke={cv('lg.line')}
                    strokeDasharray={tk.strong ? '0' : '1 4'}
                  />
                  <text
                    x={x}
                    y={geo.height - 8}
                    textAnchor="middle"
                    fontFamily="var(--chakra-fonts-mono)"
                    fontSize="10.5"
                    fontWeight={tk.strong ? 600 : 400}
                    fill={tk.strong ? cv('fg') : cv('fg.subtle')}
                  >
                    {tk.label}
                  </text>
                </g>
              )
            })}
          </g>

          {/* alert marks */}
          {data.alerts.map((a) => {
            const lane = LANES.indexOf(a.ruleId)
            if (lane < 0) return null
            const y = geo.lanesTop + lane * L.lane + 4
            const h = L.lane - 8
            const x1 = geo.x(a.firstT)
            const w = Math.max(geo.x(a.lastT) - x1, L.markMin)
            const col = sevColor(a.severity)
            const resolved = a.status === 'resolved'
            const selected = a.id === selectedId
            return (
              <g
                key={a.id}
                role="button"
                tabIndex={0}
                aria-label={`${a.ruleId} ${a.title}, ${SEV[a.severity].label}, ${fmtStamp(a.firstT)}`}
                style={{ cursor: 'pointer', outline: 'none' }}
                onMouseDown={(e) => e.stopPropagation()}
                onClick={() => onSelect && onSelect(a.id)}
                onKeyDown={(e) =>
                  (e.key === 'Enter' || e.key === ' ') && onSelect && onSelect(a.id)
                }
                onMouseEnter={(e) => {
                  const r = wrap.current.getBoundingClientRect()
                  setTip({ alert: a, x: e.clientX - r.left, y: y + geo.height * 0 })
                }}
                onMouseLeave={() => setTip(null)}
              >
                {selected && (
                  <rect
                    x={x1 - 3}
                    y={y - 3}
                    width={w + 6}
                    height={h + 6}
                    rx="3"
                    fill="none"
                    stroke={cv('fg')}
                    strokeWidth="1.5"
                  />
                )}
                <rect
                  x={x1}
                  y={y}
                  width={w}
                  height={h}
                  rx="2"
                  fill={resolved ? 'none' : col}
                  stroke={col}
                  strokeWidth={resolved ? 1.5 : 0}
                  opacity={resolved ? 0.8 : 0.95}
                />
                {a.status === 'investigating' && (
                  <rect
                    x={x1}
                    y={y + h - 3}
                    width={w}
                    height="3"
                    rx="1"
                    fill={cv('fg')}
                    opacity="0.55"
                  />
                )}
              </g>
            )
          })}

          {/* hover rule and brush */}
          {hover && !drag && (
            <g pointerEvents="none">
              <line
                x1={hover.x}
                x2={hover.x}
                y1={geo.top}
                y2={geo.height - L.axis + 4}
                stroke={cv('fg')}
                strokeOpacity="0.5"
              />
              <rect
                x={Math.min(Math.max(hover.x - 44, 2), width - 90)}
                y={geo.height - 22}
                width="88"
                height="17"
                rx="2"
                fill={cv('fg')}
              />
              <text
                x={Math.min(Math.max(hover.x - 44, 2), width - 90) + 44}
                y={geo.height - 10}
                textAnchor="middle"
                fontFamily="var(--chakra-fonts-mono)"
                fontSize="10.5"
                fill={cv('fg.inverted')}
              >
                {fmtDay(hover.t)} {fmtClock(hover.t, true)}
              </text>
            </g>
          )}
          {drag && (
            <rect
              pointerEvents="none"
              x={Math.min(drag.x0, drag.x1)}
              y={geo.top}
              width={Math.abs(drag.x1 - drag.x0)}
              height={geo.height - geo.top - L.axis + 4}
              fill={cv('fg')}
              opacity="0.09"
              stroke={cv('fg')}
              strokeOpacity="0.5"
            />
          )}
        </svg>
      )}

      {tip && (
        <Box
          position="absolute"
          pointerEvents="none"
          zIndex={3}
          left={`${Math.min(Math.max(tip.x + 12, 8), Math.max(width - 270, 8))}px`}
          top={`${geo.lanesTop + LANES.indexOf(tip.alert.ruleId) * L.lane + L.lane + 6}px`}
          w="260px"
          bg="lg.raised"
          borderWidth="1px"
          borderColor="lg.lineStrong"
          rounded="md"
          p="10px 12px"
          boxShadow="0 8px 24px rgba(0,0,0,.28)"
        >
          <Flex align="center" gap="2" color={`sev.${tip.alert.severity}`} mb="2px">
            <Text
              fontFamily="mono"
              fontSize="10.5px"
              fontWeight="600"
              letterSpacing="0.1em"
              textTransform="uppercase"
            >
              {SEV[tip.alert.severity].label} · {tip.alert.ruleId}
            </Text>
          </Flex>
          <Text fontSize="13px" fontWeight="550" lineHeight="1.3">
            {tip.alert.title}
          </Text>
          <Text fontFamily="mono" fontSize="11px" color="fg.muted" mt="4px">
            {ruleName(tip.alert.ruleId)}
          </Text>
          <Text fontFamily="mono" fontSize="11px" color="fg.subtle">
            {fmtStamp(tip.alert.firstT)} UTC
          </Text>
        </Box>
      )}

      {data.buckets.length === 0 && (
        <Flex
          position="absolute"
          inset="0"
          align="center"
          justify="center"
          color="fg.subtle"
          fontSize="13px"
        >
          No events in this range
        </Flex>
      )}
    </Box>
  )
}

function shortName(id) {
  return RULE_META.find((r) => r.id === id)?.short ?? id
}

function bucketLabel(ms) {
  if (ms < 60e3) return `${Math.round(ms / 1000)}s`
  if (ms < 3600e3) return `${Math.round(ms / 60e3)} min`
  if (ms < DAY) return `${Math.round(ms / 3600e3)} h`
  return `${Math.round(ms / DAY)} d`
}
