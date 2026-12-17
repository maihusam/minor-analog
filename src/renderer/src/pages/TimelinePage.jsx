import { useCallback, useEffect, useState } from 'react'
import { Minimize2, MousePointerClick, X } from 'lucide-react'
import { AnimatePresence, motion } from 'motion/react'
import { api } from '../lib/api.js'
import { useApp } from '../state/AppState.jsx'
import { Timeline } from '../charts/Timeline.jsx'
import { PageHeader } from '../components/common.jsx'
import { Button, Card } from '../components/ui.jsx'
import { Rise, Skeleton } from '../components/motion.jsx'
import { EASE } from '../lib/ease.js'
import { AlertDetail } from './AlertDetail.jsx'
import { EmptyHome } from './Overview.jsx'
import { fmtNum, fmtRange } from '../lib/format.js'

export default function TimelinePage() {
  const { imports, activeId, summary } = useApp()
  const [range, setRange] = useState(null) // { from, to } or null for the whole file
  const [data, setData] = useState(null)
  const [selected, setSelected] = useState(null)

  useEffect(() => setRange(null), [activeId])

  const load = useCallback(async () => {
    if (!activeId) return
    try {
      setData(await api.getTimeline(activeId, range?.from, range?.to))
    } catch {
      /* import removed while loading */
    }
  }, [activeId, range])

  useEffect(() => {
    load()
  }, [load, summary?.byStatus?.resolved, summary?.byStatus?.investigating])

  useEffect(() => {
    if (!selected) return
    const onKey = (e) => e.key === 'Escape' && !e.defaultPrevented && setSelected(null)
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [selected])

  if (imports === null) return null
  if (!imports.length) return <EmptyHome />
  if (!data) return <Skeleton rows={2} height={240} />

  const visible = data.buckets.reduce((n, b) => n + b.n, 0)

  return (
    <div className="page">
      <PageHeader
        title="Timeline"
        description={`${fmtRange(data.from, data.to)} UTC · ${fmtNum(visible)} events · ${data.alerts.length} alerts`}
      >
        {range && (
          <Button onClick={() => setRange(null)}>
            <Minimize2 size={14} />
            Show whole file
          </Button>
        )}
      </PageHeader>

      <Card
        title={range ? 'Zoomed in' : 'The whole file'}
        description={
          range
            ? 'Double-click the chart to reset. Dashed boxes are incidents.'
            : 'Drag across the chart to zoom. Dashed boxes are incidents: alerts that share evidence or the same subject.'
        }
      >
        <Timeline
          data={data}
          variant="full"
          selectedId={selected}
          onSelect={setSelected}
          zoomed={!!range}
          onZoom={(a, b) => setRange(a == null ? null : { from: a, to: b })}
        />
      </Card>

      <Rise className="empty">
        <MousePointerClick />
        <p className="strong">Select a mark to read the alert</p>
        <p className="small">Its details open beside the chart. Press Esc to close them.</p>
      </Rise>

      <AnimatePresence>
        {selected && (
          <>
            <motion.div
              key="scrim"
              className="drawer-scrim"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setSelected(null)}
            />
            <motion.aside
              key="drawer"
              className="drawer"
              aria-label="Alert details"
              initial={{ x: '100%' }}
              animate={{ x: 0 }}
              exit={{ x: '100%' }}
              transition={{ duration: 0.38, ease: EASE }}
            >
              <Button
                size="sm"
                iconOnly
                leadingIcon={X}
                className="drawer-close"
                aria-label="Close details"
                onClick={() => setSelected(null)}
              />
              <div className="drawer-body">
                <AlertDetail key={selected} alertId={selected} />
              </div>
            </motion.aside>
          </>
        )}
      </AnimatePresence>
    </div>
  )
}
