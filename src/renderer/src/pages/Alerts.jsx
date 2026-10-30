import { useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate, useParams, useSearchParams } from 'react-router-dom'
import {
  Badge,
  Box,
  Flex,
  Heading,
  HStack,
  Input,
  InputGroup,
  Kbd,
  NativeSelect,
  SegmentGroup,
  Stack,
  Tag,
  Text
} from '@chakra-ui/react'
import { Search, ShieldCheck } from 'lucide-react'
import { RULE_META } from '@shared/ruleMeta.js'
import { useApp } from '../state/AppState.jsx'
import { SeverityBadge, StatusBadge } from '../components/common.jsx'
import { AlertDetail } from './AlertDetail.jsx'
import { EmptyHome } from './Overview.jsx'
import { fmtNum, fmtStampShort, SEV } from '../lib/format.js'

const SEVS = ['critical', 'high', 'medium', 'low']

export default function Alerts() {
  const { imports, alerts, summary, updateAlert } = useApp()
  const { id } = useParams()
  const nav = useNavigate()
  const [params, setParams] = useSearchParams()
  const [search, setSearch] = useState('')
  const [sev, setSev] = useState('')
  const [status, setStatus] = useState('open') // 'open' hides resolved
  const [sort, setSort] = useState('severity')
  const searchRef = useRef(null)
  const listRef = useRef(null)
  const rule = params.get('rule')

  const selectedId = id ? Number(id) : null

  const counts = useMemo(() => {
    const c = { all: alerts.length }
    for (const s of SEVS) c[s] = alerts.filter((a) => a.severity === s).length
    c.open = alerts.filter((a) => a.status !== 'resolved').length
    c.resolved = alerts.length - c.open
    return c
  }, [alerts])

  const shown = useMemo(() => {
    const q = search.trim().toLowerCase()
    const list = alerts.filter((a) => {
      if (rule && a.ruleId !== rule) return false
      if (sev && a.severity !== sev) return false
      if (status === 'open' && a.status === 'resolved') return false
      if (status === 'resolved' && a.status !== 'resolved') return false
      if (q && !`${a.title} ${a.subject || ''} ${a.ruleId} ${a.summary}`.toLowerCase().includes(q))
        return false
      return true
    })
    list.sort((a, b) =>
      sort === 'time'
        ? a.firstT - b.firstT
        : SEV[a.severity].rank - SEV[b.severity].rank || a.firstT - b.firstT
    )
    return list
  }, [alerts, search, sev, status, sort, rule])

  // open the first alert automatically, so the detail panel is never empty
  useEffect(() => {
    if (!selectedId && shown.length)
      nav(`/alerts/${shown[0].id}${params.toString() ? '?' + params : ''}`, { replace: true })
  }, [selectedId, shown, nav, params])

  useEffect(() => {
    listRef.current?.querySelector('[aria-current="true"]')?.scrollIntoView({ block: 'nearest' })
  }, [selectedId])

  // J/K and arrows move, 1/2/3 set the status, / searches
  useEffect(() => {
    const onKey = (e) => {
      const el = document.activeElement
      const typing =
        el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.isContentEditable)
      if (e.key === '/' && !typing) {
        e.preventDefault()
        searchRef.current?.focus()
        return
      }
      if (typing || e.ctrlKey || e.metaKey || e.altKey) return
      const i = shown.findIndex((a) => a.id === selectedId)
      if (['j', 'ArrowDown'].includes(e.key) && i < shown.length - 1) {
        e.preventDefault()
        nav(`/alerts/${shown[i + 1].id}${params.toString() ? '?' + params : ''}`)
      } else if (['k', 'ArrowUp'].includes(e.key) && i > 0) {
        e.preventDefault()
        nav(`/alerts/${shown[i - 1].id}${params.toString() ? '?' + params : ''}`)
      } else if (['1', '2', '3'].includes(e.key) && selectedId) {
        updateAlert(selectedId, { status: ['new', 'investigating', 'resolved'][Number(e.key) - 1] })
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [shown, selectedId, nav, params, updateAlert])

  if (imports === null) return null
  if (!imports.length) return <EmptyHome />

  const clearRule = () => {
    params.delete('rule')
    setParams(params, { replace: true })
  }

  return (
    <Flex h="full" minH="0">
      <Flex direction="column" w="md" flex="none" borderRightWidth="1px" minH="0">
        <Stack gap="3" p="4" borderBottomWidth="1px">
          <HStack justify="space-between">
            <Heading size="lg">Alerts</Heading>
            <Text fontSize="sm" color="fg.muted">
              {shown.length} of {fmtNum(alerts.length)}
            </Text>
          </HStack>

          <InputGroup
            startElement={<Search size={14} />}
            endElement={!search ? <Kbd>/</Kbd> : undefined}
          >
            <Input
              ref={searchRef}
              size="sm"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search title, user, IP"
              aria-label="Search alerts"
            />
          </InputGroup>

          <SegmentGroup.Root
            size="sm"
            value={status}
            onValueChange={(e) => setStatus(e.value)}
            w="full"
          >
            <SegmentGroup.Indicator />
            <SegmentGroup.Items
              items={[
                { value: 'open', label: `Open (${counts.open})` },
                { value: 'resolved', label: `Resolved (${counts.resolved})` },
                { value: 'all', label: 'All' }
              ]}
            />
          </SegmentGroup.Root>

          <HStack gap="2">
            <NativeSelect.Root size="sm">
              <NativeSelect.Field
                aria-label="Filter by severity"
                value={sev}
                onChange={(e) => setSev(e.target.value)}
              >
                <option value="">Any severity</option>
                {SEVS.map((s) => (
                  <option key={s} value={s} disabled={!counts[s]}>
                    {SEV[s].label} ({counts[s]})
                  </option>
                ))}
              </NativeSelect.Field>
              <NativeSelect.Indicator />
            </NativeSelect.Root>
            <NativeSelect.Root size="sm">
              <NativeSelect.Field
                aria-label="Sort alerts"
                value={sort}
                onChange={(e) => setSort(e.target.value)}
              >
                <option value="severity">Sort by severity</option>
                <option value="time">Sort by time</option>
              </NativeSelect.Field>
              <NativeSelect.Indicator />
            </NativeSelect.Root>
          </HStack>

          {rule && (
            <HStack>
              <Text fontSize="sm" color="fg.muted">
                Filtered by
              </Text>
              <Tag.Root>
                <Tag.Label>
                  {rule} · {RULE_META.find((r) => r.id === rule)?.short}
                </Tag.Label>
                <Tag.EndElement>
                  <Tag.CloseTrigger aria-label="Clear rule filter" onClick={clearRule} />
                </Tag.EndElement>
              </Tag.Root>
            </HStack>
          )}
        </Stack>

        <Box ref={listRef} flex="1" overflowY="auto" role="listbox" aria-label="Alerts">
          {shown.length === 0 && (
            <Stack align="center" textAlign="center" px="8" py="12" color="fg.muted" gap="2">
              <ShieldCheck size={28} />
              <Text fontWeight="medium" color="fg">
                {alerts.length === 0 ? 'No alerts' : 'Nothing matches'}
              </Text>
              <Text fontSize="sm">
                {alerts.length === 0
                  ? `None of the ${summary ? 8 - summary.skippedRules.length : 8} checks found anything in this file.`
                  : 'Loosen a filter, or search for something else.'}
              </Text>
            </Stack>
          )}
          {shown.map((a) => {
            const on = a.id === selectedId
            return (
              <Box
                key={a.id}
                as="button"
                role="option"
                aria-selected={on}
                aria-current={on ? 'true' : undefined}
                onClick={() => nav(`/alerts/${a.id}${params.toString() ? '?' + params : ''}`)}
                display="block"
                w="full"
                textAlign="start"
                px="4"
                py="3"
                borderBottomWidth="1px"
                bg={on ? 'blue.subtle' : undefined}
                _hover={{ bg: on ? 'blue.subtle' : 'bg.muted' }}
                opacity={a.status === 'resolved' ? 0.6 : 1}
              >
                <HStack gap="2" mb="1" wrap="wrap">
                  <SeverityBadge severity={a.severity} size="xs" />
                  <Text fontSize="xs" color="fg.muted">
                    {a.ruleId} · {fmtStampShort(a.firstT)}
                  </Text>
                  <HStack gap="1" ml="auto">
                    {a.incident != null && (
                      <Badge size="xs" colorPalette="purple">
                        Incident {a.incident}
                      </Badge>
                    )}
                    {a.status !== 'new' && <StatusBadge status={a.status} size="xs" />}
                  </HStack>
                </HStack>
                <Text fontWeight="medium" lineClamp={2}>
                  {a.title}
                </Text>
                {a.subject && (
                  <Text fontSize="sm" color="fg.muted" truncate>
                    {a.subject}
                  </Text>
                )}
              </Box>
            )
          })}
        </Box>

        <HStack
          gap="4"
          px="4"
          h="9"
          flex="none"
          borderTopWidth="1px"
          fontSize="xs"
          color="fg.muted"
        >
          <HStack gap="1">
            <Kbd>J</Kbd>
            <Kbd>K</Kbd> move
          </HStack>
          <HStack gap="1">
            <Kbd>1</Kbd>
            <Kbd>2</Kbd>
            <Kbd>3</Kbd> set status
          </HStack>
        </HStack>
      </Flex>

      <Box flex="1" overflowY="auto" minW="0">
        {selectedId ? (
          <AlertDetail alertId={selectedId} />
        ) : (
          <Flex h="full" align="center" justify="center" direction="column" color="fg.muted">
            <Text fontWeight="medium">No alert selected</Text>
            <Text fontSize="sm">Pick one from the list.</Text>
          </Flex>
        )}
      </Box>
    </Flex>
  )
}
