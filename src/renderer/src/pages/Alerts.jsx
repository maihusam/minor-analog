import { useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { Box, chakra, Flex, Text } from '@chakra-ui/react'
import { ArrowUpDown, Search, ShieldCheck, X } from 'lucide-react'
import { RULE_META } from '@shared/ruleMeta.js'
import { useApp } from '../state/AppState.jsx'
import { Chip, Eyebrow, Kbd, SeverityMark, StatusMark } from '../components/ui.jsx'
import { AlertDetail } from './AlertDetail.jsx'
import { EmptyHome } from './Overview.jsx'
import { fmtNum, fmtStampShort, SEV, STATUS_LABEL } from '../lib/format.js'

const SEVS = ['critical', 'high', 'medium', 'low']

export default function Alerts() {
  const { imports, alerts, summary, updateAlert } = useApp()
  const { id } = useParams()
  const nav = useNavigate()
  const [params, setParams] = useSearchParams()
  const [search, setSearch] = useState('')
  const [sev, setSev] = useState(null)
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

  // open the first alert automatically on wide screens, so the panel is never empty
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
    <Flex h="100%" minH="0">
      <Flex
        direction="column"
        w="420px"
        flex="none"
        borderRightWidth="1px"
        borderColor="lg.line"
        minH="0"
      >
        <Box p="16px 16px 12px" borderBottomWidth="1px" borderColor="lg.line">
          <Flex align="baseline" justify="space-between">
            <Text as="h1" fontFamily="heading" fontSize="26px" letterSpacing="-0.015em">
              Alerts
            </Text>
            <Text className="num" fontFamily="mono" fontSize="12px" color="fg.subtle">
              {shown.length} of {fmtNum(alerts.length)}
            </Text>
          </Flex>
          <Flex
            align="center"
            gap="8px"
            h="34px"
            px="10px"
            mt="12px"
            borderWidth="1px"
            borderColor="lg.lineStrong"
            rounded="sm"
            bg="lg.panel"
            _focusWithin={{ borderColor: 'fg' }}
          >
            <Search size={14} />
            <chakra.input
              ref={searchRef}
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search title, user, IP"
              aria-label="Search alerts"
              flex="1"
              bg="transparent"
              outline="none"
              fontSize="13px"
              _placeholder={{ color: 'fg.subtle' }}
            />
            {search ? (
              <chakra.button
                aria-label="Clear search"
                onClick={() => setSearch('')}
                color="fg.subtle"
              >
                <X size={14} />
              </chakra.button>
            ) : (
              <Kbd>/</Kbd>
            )}
          </Flex>
          <Flex gap="6px" mt="10px" wrap="wrap">
            <Chip active={!sev} onClick={() => setSev(null)}>
              Any
            </Chip>
            {SEVS.map((s) => (
              <Chip
                key={s}
                active={sev === s}
                onClick={() => setSev(sev === s ? null : s)}
                count={counts[s]}
                disabled={!counts[s]}
                style={!counts[s] ? { opacity: 0.4 } : undefined}
              >
                <SeverityMark severity={s} size={9} /> {SEV[s].label}
              </Chip>
            ))}
          </Flex>
          <Flex gap="6px" mt="8px" wrap="wrap" align="center">
            <Chip active={status === 'open'} onClick={() => setStatus('open')} count={counts.open}>
              Open
            </Chip>
            <Chip
              active={status === 'resolved'}
              onClick={() => setStatus('resolved')}
              count={counts.resolved}
            >
              Resolved
            </Chip>
            <Chip active={status === 'all'} onClick={() => setStatus('all')}>
              All
            </Chip>
            <Box flex="1" />
            <chakra.button
              onClick={() => setSort(sort === 'severity' ? 'time' : 'severity')}
              display="inline-flex"
              alignItems="center"
              gap="5px"
              fontSize="12px"
              color="fg.muted"
              _hover={{ color: 'fg' }}
              title="Change sort order"
            >
              <ArrowUpDown size={13} /> {sort === 'severity' ? 'By severity' : 'By time'}
            </chakra.button>
          </Flex>
          {rule && (
            <Flex mt="10px" align="center" gap="8px" fontSize="12.5px">
              <Text color="fg.muted">Rule</Text>
              <Text fontFamily="mono">
                {rule} · {RULE_META.find((r) => r.id === rule)?.short}
              </Text>
              <chakra.button
                aria-label="Clear rule filter"
                onClick={clearRule}
                color="fg.subtle"
                _hover={{ color: 'fg' }}
              >
                <X size={14} />
              </chakra.button>
            </Flex>
          )}
        </Box>

        <Box ref={listRef} flex="1" overflowY="auto" role="listbox" aria-label="Alerts">
          {shown.length === 0 && (
            <Flex
              direction="column"
              align="center"
              textAlign="center"
              px="30px"
              py="60px"
              color="fg.muted"
              gap="10px"
            >
              <ShieldCheck size={28} strokeWidth={1.4} />
              <Text fontFamily="heading" fontSize="20px" color="fg">
                {alerts.length === 0 ? 'No alerts' : 'Nothing matches'}
              </Text>
              <Text fontSize="13px">
                {alerts.length === 0
                  ? `None of the ${summary ? 8 - summary.skippedRules.length : 8} checks found anything in this file.`
                  : 'Loosen a filter, or search for something else.'}
              </Text>
            </Flex>
          )}
          {shown.map((a) => {
            const on = a.id === selectedId
            return (
              <chakra.button
                key={a.id}
                role="option"
                aria-selected={on}
                aria-current={on ? 'true' : undefined}
                onClick={() => nav(`/alerts/${a.id}${params.toString() ? '?' + params : ''}`)}
                display="grid"
                gridTemplateColumns="14px 1fr"
                gap="12px"
                w="100%"
                textAlign="left"
                px="16px"
                py="12px"
                borderBottomWidth="1px"
                borderColor="lg.line"
                position="relative"
                bg={on ? 'lg.sunken' : 'transparent'}
                _hover={{ bg: 'lg.sunken' }}
                opacity={a.status === 'resolved' ? 0.62 : 1}
              >
                {on && (
                  <Box position="absolute" left="0" top="0" bottom="0" w="3px" bg="accent.solid" />
                )}
                <Box pt="3px">
                  <SeverityMark severity={a.severity} size={12} />
                </Box>
                <Box minW="0">
                  <Flex justify="space-between" gap="10px" align="baseline">
                    <Text fontFamily="mono" fontSize="11px" color="fg.subtle" whiteSpace="nowrap">
                      {a.ruleId} · {fmtStampShort(a.firstT)}
                    </Text>
                    <Flex align="center" gap="6px" title={STATUS_LABEL[a.status]}>
                      {a.incident != null && (
                        <Text
                          fontFamily="mono"
                          fontSize="10px"
                          letterSpacing="0.06em"
                          color="accent.solid"
                        >
                          INC {a.incident}
                        </Text>
                      )}
                      <StatusMark status={a.status} size={11} />
                    </Flex>
                  </Flex>
                  <Text fontSize="14px" fontWeight="550" lineHeight="1.3" mt="2px" lineClamp={2}>
                    {a.title}
                  </Text>
                  {a.subject && (
                    <Text fontFamily="mono" fontSize="11.5px" color="fg.muted" mt="2px" truncate>
                      {a.subject}
                    </Text>
                  )}
                </Box>
              </chakra.button>
            )
          })}
        </Box>

        <Flex
          gap="16px"
          px="16px"
          h="34px"
          align="center"
          borderTopWidth="1px"
          borderColor="lg.line"
          fontSize="11.5px"
          color="fg.subtle"
          flex="none"
        >
          <Flex gap="5px" align="center">
            <Kbd>J</Kbd>
            <Kbd>K</Kbd> move
          </Flex>
          <Flex gap="5px" align="center">
            <Kbd>1</Kbd>
            <Kbd>2</Kbd>
            <Kbd>3</Kbd> status
          </Flex>
        </Flex>
      </Flex>

      <Box flex="1" overflowY="auto" minW="0">
        {selectedId ? (
          <AlertDetail alertId={selectedId} />
        ) : (
          <Flex
            h="100%"
            align="center"
            justify="center"
            direction="column"
            color="fg.subtle"
            gap="8px"
          >
            <Eyebrow>No alert selected</Eyebrow>
            <Text fontSize="14px">Pick one from the list.</Text>
          </Flex>
        )}
      </Box>
    </Flex>
  )
}
