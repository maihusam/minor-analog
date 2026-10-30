import { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Box, chakra, Flex, Grid, Text } from '@chakra-ui/react'
import { ArrowRight, Check, FileUp, Sparkles } from 'lucide-react'
import { RULE_META } from '@shared/ruleMeta.js'
import { api } from '../lib/api.js'
import { useApp } from '../state/AppState.jsx'
import { Timeline } from '../charts/Timeline.jsx'
import { Btn, Eyebrow, Figure, LedgerArt, SectionTitle, SevTag } from '../components/ui.jsx'
import { fmtNum, fmtRange, fmtStampShort, plural, sevColor } from '../lib/format.js'

export function EmptyHome() {
  const { startImport } = useApp()
  const nav = useNavigate()
  const go = (kind) => {
    nav('/import')
    startImport(kind)
  }
  return (
    <Flex
      direction="column"
      align="center"
      justify="center"
      minH="100%"
      px="40px"
      py="60px"
      textAlign="center"
      className="rise"
    >
      <LedgerArt width={300} />
      <Eyebrow mt="32px">No case open</Eyebrow>
      <Text
        as="h1"
        fontFamily="heading"
        fontSize="54px"
        lineHeight="1.05"
        letterSpacing="-0.025em"
        mt="10px"
      >
        Nothing to look at yet.
      </Text>
      <Text color="fg.muted" fontSize="16px" maxW="520px" mt="14px" lineHeight="1.6">
        Give LogGuard a CSV of security logs. It checks eight patterns of suspicious behaviour, ties
        related alerts together, and explains each one in plain language, all without leaving this
        computer.
      </Text>
      <Flex gap="12px" mt="28px">
        <Btn variant="primary" icon={<FileUp size={15} />} onClick={() => go('dialog')}>
          Choose a CSV file
        </Btn>
        <Btn icon={<Sparkles size={15} />} onClick={() => go('sample')}>
          Try the sample dataset
        </Btn>
      </Flex>
      <Text fontSize="12.5px" color="fg.subtle" mt="18px">
        You can also drop a file anywhere in this window.
      </Text>
    </Flex>
  )
}

function Headline({ summary, alerts }) {
  const nav = useNavigate()
  const n = summary.totalAlerts
  const urgent = alerts.filter(
    (a) => a.status === 'new' && (a.severity === 'critical' || a.severity === 'high')
  )
  const open = alerts.filter((a) => a.status !== 'resolved').length
  const top = urgent[0]

  let lead
  if (n === 0) lead = 'All clear.'
  else lead = `${plural(n, 'alert')} across ${fmtNum(summary.totalEvents)} events.`

  let sub
  if (n === 0) {
    const skipped = summary.skippedRules.length
    sub = `Nothing in this file matched the ${8 - skipped} rules that could be checked.${skipped ? ` ${plural(skipped, 'rule')} could not run because the columns they need are missing.` : ''}`
  } else if (open === 0) {
    sub = 'Every alert has been resolved.'
  } else if (top) {
    sub = (
      <>
        {plural(urgent.length, 'critical or high alert')} {urgent.length === 1 ? 'is' : 'are'} still
        new. Start with{' '}
        <chakra.button
          onClick={() => nav(`/alerts/${top.id}`)}
          fontWeight="550"
          textDecoration="underline"
          textDecorationColor="accent.solid"
          textUnderlineOffset="4px"
          textDecorationThickness="2px"
          _hover={{ color: 'accent.solid' }}
        >
          {top.title}
        </chakra.button>
        .
      </>
    )
  } else {
    sub = `${plural(open, 'alert')} still open, none of them critical or high.`
  }

  return (
    <Box>
      <Text
        as="h1"
        fontFamily="heading"
        fontSize="46px"
        fontWeight="400"
        lineHeight="1.08"
        letterSpacing="-0.025em"
        maxW="900px"
      >
        {lead}
      </Text>
      <Text fontSize="16.5px" color="fg.muted" mt="10px" maxW="780px" lineHeight="1.55">
        {sub}
      </Text>
    </Box>
  )
}

function RuleLedger({ summary }) {
  const nav = useNavigate()
  const counts = Object.fromEntries(summary.byRule.map((r) => [r.ruleId, r.n]))
  const skipped = Object.fromEntries(summary.skippedRules.map((s) => [s.rule, s.reason]))
  const max = Math.max(1, ...Object.values(counts))

  return (
    <Box>
      <SectionTitle sub="8 checks">Rule ledger</SectionTitle>
      <Box>
        {RULE_META.map((r) => {
          const n = counts[r.id] || 0
          const skip = skipped[r.id]
          return (
            <chakra.button
              key={r.id}
              onClick={() => n && nav(`/alerts?rule=${r.id}`)}
              disabled={!n}
              w="100%"
              textAlign="left"
              display="grid"
              gridTemplateColumns="34px 1fr 96px 28px"
              alignItems="center"
              gap="10px"
              py="9px"
              borderBottomWidth="1px"
              borderColor="lg.line"
              cursor={n ? 'pointer' : 'default'}
              _hover={n ? { bg: 'lg.sunken' } : {}}
              title={skip ? `Not evaluated: ${skip}` : undefined}
            >
              <Text fontFamily="mono" fontSize="11.5px" color="fg.subtle">
                {r.id}
              </Text>
              <Box minW="0">
                <Text fontSize="13.5px" truncate color={skip ? 'fg.subtle' : 'fg'}>
                  {r.name}
                </Text>
                {skip && (
                  <Text fontSize="11.5px" color="fg.subtle">
                    Not evaluated: {skip}
                  </Text>
                )}
              </Box>
              <Box
                h="8px"
                rounded="xs"
                overflow="hidden"
                bg={skip ? 'transparent' : 'lg.sunken'}
                className={skip ? 'hatch' : undefined}
                borderWidth={skip ? '1px' : 0}
                borderColor="lg.line"
              >
                {n > 0 && (
                  <Box
                    h="100%"
                    w={`${Math.max(8, (n / max) * 100)}%`}
                    style={{ background: sevColor(r.severity) }}
                  />
                )}
              </Box>
              <Text
                className="num"
                fontFamily="mono"
                fontSize="13px"
                textAlign="right"
                color={n ? 'fg' : 'fg.subtle'}
              >
                {skip ? '—' : n || <Check size={13} />}
              </Text>
            </chakra.button>
          )
        })}
      </Box>
    </Box>
  )
}

function Queue({ alerts }) {
  const nav = useNavigate()
  const list = alerts.filter((a) => a.status !== 'resolved').slice(0, 7)
  return (
    <Box>
      <SectionTitle
        sub="most severe first"
        right={
          <chakra.button
            fontSize="12.5px"
            color="fg.muted"
            display="inline-flex"
            alignItems="center"
            gap="4px"
            _hover={{ color: 'fg' }}
            onClick={() => nav('/alerts')}
          >
            All alerts <ArrowRight size={13} />
          </chakra.button>
        }
      >
        Needs attention
      </SectionTitle>
      {list.length === 0 && (
        <Text py="22px" color="fg.muted" fontSize="14px">
          Nothing is waiting. Resolved alerts stay available under Alerts.
        </Text>
      )}
      {list.map((a) => (
        <chakra.button
          key={a.id}
          onClick={() => nav(`/alerts/${a.id}`)}
          w="100%"
          textAlign="left"
          display="grid"
          gridTemplateColumns="92px 1fr auto"
          gap="14px"
          alignItems="center"
          py="11px"
          borderBottomWidth="1px"
          borderColor="lg.line"
          _hover={{ bg: 'lg.sunken' }}
          role="link"
        >
          <SevTag severity={a.severity} />
          <Box minW="0">
            <Text fontSize="14px" fontWeight="550" truncate>
              {a.title}
            </Text>
            <Text fontFamily="mono" fontSize="11.5px" color="fg.subtle" truncate>
              {a.ruleId} · {a.subject} · {fmtStampShort(a.firstT)} UTC
            </Text>
          </Box>
          <Flex align="center" gap="10px">
            {a.status === 'investigating' && (
              <Text
                fontFamily="mono"
                fontSize="10.5px"
                letterSpacing="0.08em"
                textTransform="uppercase"
                color="accent.solid"
              >
                Investigating
              </Text>
            )}
            <ArrowRight size={14} />
          </Flex>
        </chakra.button>
      ))}
    </Box>
  )
}

export default function Overview() {
  const { imports, activeId, active, summary, alerts } = useApp()
  const nav = useNavigate()
  const [tl, setTl] = useState(null)

  useEffect(() => {
    if (!activeId) return
    let live = true
    api
      .getTimeline(activeId)
      .then((d) => live && setTl(d))
      .catch(() => {})
    return () => {
      live = false
    }
  }, [
    activeId,
    summary?.totalAlerts,
    summary?.byStatus?.resolved,
    summary?.byStatus?.investigating
  ])

  const stats = useMemo(() => {
    if (!summary) return null
    const crit = summary.bySeverity.critical || 0
    const high = summary.bySeverity.high || 0
    const open = alerts.filter((a) => a.status !== 'resolved').length
    return { crit, high, open }
  }, [summary, alerts])

  if (imports === null) return null
  if (!imports.length || !active) return <EmptyHome />
  if (!summary || !stats) return null

  return (
    <Box maxW="1240px" mx="auto" px="44px" pt="34px" pb="60px" className="rise">
      <Eyebrow>
        Case · {active.filename} · {fmtRange(summary.firstT, summary.lastT)} UTC
      </Eyebrow>
      <Box mt="10px">
        <Headline summary={summary} alerts={alerts} />
      </Box>

      <Grid
        templateColumns={{ base: 'repeat(2, 1fr)', xl: 'repeat(5, 1fr)' }}
        mt="34px"
        borderTopWidth="1px"
        borderBottomWidth="1px"
        borderColor="lg.line"
      >
        {[
          { label: 'Events read', value: fmtNum(summary.totalEvents), sub: 'rows in the file' },
          { label: 'Alerts', value: fmtNum(summary.totalAlerts), sub: `${stats.open} still open` },
          {
            label: 'Critical + high',
            value: `${stats.crit} + ${stats.high}`,
            sub: 'highest severities',
            tone: stats.crit ? 'sev.critical' : undefined
          },
          {
            label: 'Incidents',
            value: fmtNum(summary.incidents),
            sub: summary.incidents ? 'related alerts, grouped' : 'no related alerts'
          },
          {
            label: 'Rows rejected',
            value: fmtNum(active.rejectedCount),
            sub: active.rejectedCount ? 'malformed or invalid' : 'every row was usable'
          }
        ].map((f, i) => (
          <Figure
            key={f.label}
            {...f}
            py="18px"
            pl={i === 0 ? '0' : '24px'}
            borderLeftWidth={i === 0 ? 0 : '1px'}
            borderColor="lg.line"
          />
        ))}
      </Grid>

      <Box mt="38px">
        <SectionTitle
          sub="volume on top, one lane per rule"
          right={
            <chakra.button
              fontSize="12.5px"
              color="fg.muted"
              display="inline-flex"
              alignItems="center"
              gap="4px"
              _hover={{ color: 'fg' }}
              onClick={() => nav('/timeline')}
            >
              Open the full timeline <ArrowRight size={13} />
            </chakra.button>
          }
        >
          When it happened
        </SectionTitle>
        <Box pt="14px">
          {tl ? (
            <Timeline data={tl} variant="compact" onSelect={(id) => nav(`/alerts/${id}`)} />
          ) : (
            <Box h="214px" />
          )}
        </Box>
      </Box>

      <Grid templateColumns={{ base: '1fr', xl: '1.3fr 1fr' }} gap="52px" mt="40px">
        <Queue alerts={alerts} />
        <RuleLedger summary={summary} />
      </Grid>
    </Box>
  )
}
