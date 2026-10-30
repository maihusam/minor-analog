import { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  Badge,
  Box,
  Button,
  Card,
  EmptyState,
  Link,
  SimpleGrid,
  Skeleton,
  Stack,
  Stat,
  Table,
  Text,
  VStack
} from '@chakra-ui/react'
import { ArrowRight, FileUp, Sparkles, ShieldCheck } from 'lucide-react'
import { RULE_META } from '@shared/ruleMeta.js'
import { api } from '../lib/api.js'
import { useApp } from '../state/AppState.jsx'
import { Timeline } from '../charts/Timeline.jsx'
import { PageHeader, SeverityBadge, StatusBadge } from '../components/common.jsx'
import { fmtNum, fmtRange, fmtStampShort, plural, SEV } from '../lib/format.js'

export function EmptyHome() {
  const { startImport } = useApp()
  const nav = useNavigate()
  const go = (kind) => {
    nav('/import')
    startImport(kind)
  }
  return (
    <EmptyState.Root size="lg" py="20">
      <EmptyState.Content>
        <EmptyState.Indicator>
          <ShieldCheck />
        </EmptyState.Indicator>
        <VStack textAlign="center">
          <EmptyState.Title>No log file imported yet</EmptyState.Title>
          <EmptyState.Description maxW="lg">
            Give LogGuard a CSV of security logs. It checks eight patterns of suspicious behaviour,
            groups related alerts together, and explains each one in plain language, all without
            leaving this computer. You can also drop a file anywhere in this window.
          </EmptyState.Description>
        </VStack>
        <Stack direction="row">
          <Button colorPalette="blue" onClick={() => go('dialog')}>
            <FileUp size={16} />
            Choose a CSV file
          </Button>
          <Button variant="outline" onClick={() => go('sample')}>
            <Sparkles size={16} />
            Try the sample dataset
          </Button>
        </Stack>
      </EmptyState.Content>
    </EmptyState.Root>
  )
}

function Summary({ summary, alerts }) {
  const nav = useNavigate()
  const n = summary.totalAlerts
  const urgent = alerts.filter(
    (a) => a.status === 'new' && (a.severity === 'critical' || a.severity === 'high')
  )
  const open = alerts.filter((a) => a.status !== 'resolved').length
  const top = urgent[0]

  if (n === 0) {
    const skipped = summary.skippedRules.length
    return (
      <Text color="fg.muted">
        All clear. Nothing in this file matched the {8 - skipped} rules that could be checked.
        {skipped
          ? ` ${plural(skipped, 'rule')} could not run because the columns they need are missing.`
          : ''}
      </Text>
    )
  }
  if (open === 0) return <Text color="fg.muted">Every alert has been resolved.</Text>
  if (top) {
    return (
      <Text color="fg.muted">
        {plural(urgent.length, 'critical or high alert')} {urgent.length === 1 ? 'is' : 'are'} still
        new. Start with{' '}
        <Link as="button" onClick={() => nav(`/alerts/${top.id}`)}>
          {top.title}
        </Link>
        .
      </Text>
    )
  }
  return (
    <Text color="fg.muted">{plural(open, 'alert')} still open, none of them critical or high.</Text>
  )
}

function RuleTable({ summary }) {
  const nav = useNavigate()
  const counts = Object.fromEntries(summary.byRule.map((r) => [r.ruleId, r.n]))
  const skipped = Object.fromEntries(summary.skippedRules.map((s) => [s.rule, s.reason]))

  return (
    <Card.Root>
      <Card.Header>
        <Card.Title>Rules</Card.Title>
        <Card.Description>Alerts found by each of the 8 checks</Card.Description>
      </Card.Header>
      <Card.Body>
        <Table.Root size="sm" interactive>
          <Table.Body>
            {RULE_META.map((r) => {
              const n = counts[r.id] || 0
              const skip = skipped[r.id]
              return (
                <Table.Row
                  key={r.id}
                  cursor={n ? 'pointer' : 'default'}
                  onClick={() => n && nav(`/alerts?rule=${r.id}`)}
                >
                  <Table.Cell w="12" color="fg.muted">
                    {r.id}
                  </Table.Cell>
                  <Table.Cell>
                    <Text color={skip ? 'fg.muted' : undefined}>{r.name}</Text>
                    {skip && (
                      <Text fontSize="xs" color="fg.muted">
                        Not evaluated: {skip}
                      </Text>
                    )}
                  </Table.Cell>
                  <Table.Cell>
                    <Badge colorPalette={SEV[r.severity].palette} variant="subtle">
                      {SEV[r.severity].label}
                    </Badge>
                  </Table.Cell>
                  <Table.Cell textAlign="end">{skip ? <Badge>Skipped</Badge> : n}</Table.Cell>
                </Table.Row>
              )
            })}
          </Table.Body>
        </Table.Root>
      </Card.Body>
    </Card.Root>
  )
}

function Queue({ alerts }) {
  const nav = useNavigate()
  const list = alerts.filter((a) => a.status !== 'resolved').slice(0, 7)
  return (
    <Card.Root>
      <Card.Header>
        <Card.Title>Needs attention</Card.Title>
        <Card.Description>Open alerts, most severe first</Card.Description>
      </Card.Header>
      <Card.Body>
        {list.length === 0 ? (
          <Text px="6" color="fg.muted">
            Nothing is waiting. Resolved alerts stay available under Alerts.
          </Text>
        ) : (
          <Table.Root size="sm" interactive>
            <Table.Body>
              {list.map((a) => (
                <Table.Row key={a.id} cursor="pointer" onClick={() => nav(`/alerts/${a.id}`)}>
                  <Table.Cell w="24">
                    <SeverityBadge severity={a.severity} />
                  </Table.Cell>
                  <Table.Cell>
                    <Text fontWeight="medium">{a.title}</Text>
                    <Text fontSize="xs" color="fg.muted">
                      {a.ruleId} · {a.subject} · {fmtStampShort(a.firstT)} UTC
                    </Text>
                  </Table.Cell>
                  <Table.Cell textAlign="end">
                    {a.status !== 'new' && <StatusBadge status={a.status} />}
                  </Table.Cell>
                </Table.Row>
              ))}
            </Table.Body>
          </Table.Root>
        )}
      </Card.Body>
      <Card.Footer>
        <Button variant="plain" size="sm" onClick={() => nav('/alerts')}>
          All alerts <ArrowRight size={14} />
        </Button>
      </Card.Footer>
    </Card.Root>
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

  const figures = [
    { label: 'Events read', value: fmtNum(summary.totalEvents), help: 'rows in the file' },
    { label: 'Alerts', value: fmtNum(summary.totalAlerts), help: `${stats.open} still open` },
    {
      label: 'Critical / high',
      value: `${stats.crit} / ${stats.high}`,
      help: 'highest severities'
    },
    {
      label: 'Incidents',
      value: fmtNum(summary.incidents),
      help: summary.incidents ? 'related alerts, grouped' : 'no related alerts'
    },
    {
      label: 'Rows rejected',
      value: fmtNum(active.rejectedCount),
      help: active.rejectedCount ? 'malformed or invalid' : 'every row was usable'
    }
  ]

  return (
    <Stack gap="6" p="6">
      <PageHeader
        title="Overview"
        description={`${active.filename} · ${fmtRange(summary.firstT, summary.lastT)} UTC`}
      />
      <Summary summary={summary} alerts={alerts} />

      <SimpleGrid columns={{ base: 2, xl: 5 }} gap="4">
        {figures.map((f) => (
          <Card.Root key={f.label} size="sm">
            <Card.Body>
              <Stat.Root>
                <Stat.Label>{f.label}</Stat.Label>
                <Stat.ValueText>{f.value}</Stat.ValueText>
                <Stat.HelpText>{f.help}</Stat.HelpText>
              </Stat.Root>
            </Card.Body>
          </Card.Root>
        ))}
      </SimpleGrid>

      <Card.Root>
        <Card.Header>
          <Card.Title>Activity</Card.Title>
          <Card.Description>Event volume on top, one lane per rule</Card.Description>
        </Card.Header>
        <Card.Body>
          {tl ? (
            <Timeline data={tl} variant="compact" onSelect={(id) => nav(`/alerts/${id}`)} />
          ) : (
            <Skeleton h="52" />
          )}
        </Card.Body>
        <Card.Footer>
          <Button variant="plain" size="sm" onClick={() => nav('/timeline')}>
            Open the full timeline <ArrowRight size={14} />
          </Button>
        </Card.Footer>
      </Card.Root>

      <SimpleGrid columns={{ base: 1, xl: 2 }} gap="6" alignItems="start">
        <Queue alerts={alerts} />
        <RuleTable summary={summary} />
      </SimpleGrid>
      <Box h="2" />
    </Stack>
  )
}
