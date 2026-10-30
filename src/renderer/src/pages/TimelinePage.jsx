import { useCallback, useEffect, useState } from 'react'
import { Box, Flex, Text } from '@chakra-ui/react'
import { Minimize2 } from 'lucide-react'
import { api } from '../lib/api.js'
import { useApp } from '../state/AppState.jsx'
import { Timeline } from '../charts/Timeline.jsx'
import { Btn, Eyebrow } from '../components/ui.jsx'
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
    <Flex direction="column" h="100%" minH="0">
      <Box px="44px" pt="30px" pb="14px" flex="none">
        <Flex justify="space-between" align="flex-end" gap="6" wrap="wrap">
          <Box>
            <Eyebrow>Timeline</Eyebrow>
            <Text as="h1" fontFamily="heading" fontSize="34px" letterSpacing="-0.02em" mt="6px">
              {range ? 'Zoomed in' : 'The whole file'}
            </Text>
            <Text fontFamily="mono" fontSize="12px" color="fg.muted" mt="4px">
              {fmtRange(data.from, data.to)} UTC · {fmtNum(visible)} events · {data.alerts.length}{' '}
              alerts
            </Text>
          </Box>
          <Flex align="center" gap="14px">
            <Text fontSize="12.5px" color="fg.subtle">
              {range ? 'Double-click the chart to reset' : 'Drag across the chart to zoom'}
            </Text>
            {range && (
              <Btn size="sm" icon={<Minimize2 size={13} />} onClick={() => setRange(null)}>
                Whole file
              </Btn>
            )}
          </Flex>
        </Flex>
        <Box mt="22px" pt="6px" borderTopWidth="1px" borderColor="lg.line">
          <Timeline
            data={data}
            variant="full"
            selectedId={selected}
            onSelect={setSelected}
            zoomed={!!range}
            onZoom={(a, b) => setRange(a == null ? null : { from: a, to: b })}
          />
        </Box>
      </Box>

      <Box
        flex="1"
        minH="0"
        overflowY="auto"
        borderTopWidth="1px"
        borderColor="lg.line"
        bg="lg.panel"
      >
        {selected ? (
          <AlertDetail alertId={selected} />
        ) : (
          <Flex
            h="100%"
            minH="140px"
            align="center"
            justify="center"
            direction="column"
            gap="6px"
            color="fg.subtle"
            textAlign="center"
            px="20px"
          >
            <Text fontFamily="heading" fontSize="20px" color="fg.muted">
              Select a mark to read the alert
            </Text>
            <Text fontSize="13px">
              Shaded boxes with dashed outlines are incidents: alerts that share evidence or the
              same subject.
            </Text>
          </Flex>
        )}
      </Box>
    </Flex>
  )
}
