import { useCallback, useEffect, useState } from 'react'
import { Button, Card, EmptyState, Stack, Text, VStack } from '@chakra-ui/react'
import { Minimize2, MousePointerClick } from 'lucide-react'
import { api } from '../lib/api.js'
import { useApp } from '../state/AppState.jsx'
import { Timeline } from '../charts/Timeline.jsx'
import { PageHeader } from '../components/common.jsx'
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

  if (imports === null) return null
  if (!imports.length) return <EmptyHome />
  if (!data) return null

  const visible = data.buckets.reduce((n, b) => n + b.n, 0)

  return (
    <Stack gap="6" p="6">
      <PageHeader
        title="Timeline"
        description={`${fmtRange(data.from, data.to)} UTC · ${fmtNum(visible)} events · ${data.alerts.length} alerts`}
      >
        {range && (
          <Button variant="outline" size="sm" onClick={() => setRange(null)}>
            <Minimize2 size={14} />
            Show whole file
          </Button>
        )}
      </PageHeader>

      <Card.Root>
        <Card.Header>
          <Card.Title>{range ? 'Zoomed in' : 'The whole file'}</Card.Title>
          <Card.Description>
            {range
              ? 'Double-click the chart to reset. Dashed boxes are incidents.'
              : 'Drag across the chart to zoom. Dashed boxes are incidents: alerts that share evidence or the same subject.'}
          </Card.Description>
        </Card.Header>
        <Card.Body>
          <Timeline
            data={data}
            variant="full"
            selectedId={selected}
            onSelect={setSelected}
            zoomed={!!range}
            onZoom={(a, b) => setRange(a == null ? null : { from: a, to: b })}
          />
        </Card.Body>
      </Card.Root>

      {selected ? (
        <Card.Root>
          <AlertDetail alertId={selected} />
        </Card.Root>
      ) : (
        <EmptyState.Root size="sm">
          <EmptyState.Content>
            <EmptyState.Indicator>
              <MousePointerClick />
            </EmptyState.Indicator>
            <VStack textAlign="center">
              <EmptyState.Title>Select a mark to read the alert</EmptyState.Title>
              <EmptyState.Description>
                <Text>Click any bar in the rule lanes above to see its details here.</Text>
              </EmptyState.Description>
            </VStack>
          </EmptyState.Content>
        </EmptyState.Root>
      )}
    </Stack>
  )
}
