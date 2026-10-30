import { useCallback, useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  Alert,
  Badge,
  Box,
  Button,
  Card,
  Checkbox,
  Heading,
  HStack,
  SegmentGroup,
  Spinner,
  Stack,
  Table,
  Text,
  Textarea
} from '@chakra-ui/react'
import { Bot, FileText, RotateCw } from 'lucide-react'
import { RULE_BY_ID } from '@shared/ruleMeta.js'
import { api } from '../lib/api.js'
import { useApp } from '../state/AppState.jsx'
import { SeverityBadge, StatusBadge } from '../components/common.jsx'
import { fmtOffset, fmtRange, fmtStamp, fmtNum, ruleName, STATUS_LABEL } from '../lib/format.js'

const STATUS_ITEMS = ['new', 'investigating', 'resolved'].map((value) => ({
  value,
  label: STATUS_LABEL[value]
}))

function Section({ title, children, right }) {
  return (
    <Card.Root>
      <Card.Header>
        <HStack justify="space-between">
          <Card.Title>{title}</Card.Title>
          {right}
        </HStack>
      </Card.Header>
      <Card.Body>{children}</Card.Body>
    </Card.Root>
  )
}

function Explanation({ alertId, explanation, onChanged }) {
  const { ollama, toast, explain } = useApp()
  const [busy, setBusy] = useState(false)
  const pending = !explanation && !!explain

  const retry = async () => {
    setBusy(true)
    try {
      await api.retryExplain(alertId)
      onChanged()
    } catch (err) {
      toast({ title: 'No new explanation', body: err.message, tone: 'error' })
    } finally {
      setBusy(false)
    }
  }

  const ai = explanation?.source === 'llm'
  const canRetry = ollama?.running && ollama?.modelInstalled

  if (!explanation) {
    return (
      <HStack color="fg.muted">
        {pending && <Spinner size="sm" />}
        <Text>{pending ? 'Writing an explanation…' : 'No explanation yet.'}</Text>
      </HStack>
    )
  }

  return (
    <Stack gap="3">
      <Text>{explanation.text}</Text>
      <HStack gap="3" wrap="wrap">
        <Badge colorPalette={ai ? 'blue' : 'gray'} variant="subtle">
          {ai ? <Bot size={12} /> : <FileText size={12} />}
          {ai ? 'AI-generated · advisory' : 'Standard description'}
        </Badge>
        {ai ? (
          <Text fontSize="sm" color="fg.muted">
            {explanation.model} · {(explanation.durationMs / 1000).toFixed(1)} s
          </Text>
        ) : (
          <Text fontSize="sm" color="fg.muted">
            {ollama?.running
              ? 'The model was unavailable or its answer was unusable.'
              : 'Ollama is not running.'}
          </Text>
        )}
        {canRetry && (
          <Button size="xs" variant="outline" ml="auto" onClick={retry} disabled={busy}>
            {busy ? <Spinner size="xs" /> : <RotateCw size={12} />}
            {ai ? 'Rewrite' : 'Ask the model'}
          </Button>
        )}
      </HStack>
    </Stack>
  )
}

function Checklist({ alertId, items }) {
  const key = `lg-check-${alertId}`
  const [done, setDone] = useState([])
  useEffect(() => {
    try {
      setDone(JSON.parse(localStorage.getItem(key) || '[]'))
    } catch {
      setDone([])
    }
  }, [key])
  const toggle = (i) => {
    const next = done.includes(i) ? done.filter((x) => x !== i) : [...done, i]
    setDone(next)
    try {
      localStorage.setItem(key, JSON.stringify(next))
    } catch {
      /* optional convenience only */
    }
  }
  return (
    <Stack gap="3">
      {items.map((text, i) => (
        <Checkbox.Root key={i} checked={done.includes(i)} onCheckedChange={() => toggle(i)}>
          <Checkbox.HiddenInput />
          <Checkbox.Control />
          <Checkbox.Label
            color={done.includes(i) ? 'fg.muted' : undefined}
            textDecoration={done.includes(i) ? 'line-through' : undefined}
          >
            {text}
          </Checkbox.Label>
        </Checkbox.Root>
      ))}
    </Stack>
  )
}

const TYPE_PALETTE = { LOGIN_FAILED: 'red', LOGIN_SUCCESS: 'green' }

function Evidence({ events, total }) {
  const t0 = events[0]?.t ?? 0
  const detail = (e) => e.filePath || e.message || (e.port != null ? `port ${e.port}` : '')
  return (
    <Stack gap="2">
      <Table.ScrollArea borderWidth="1px" rounded="md" maxH="96">
        <Table.Root size="sm" stickyHeader>
          <Table.Header>
            <Table.Row>
              <Table.ColumnHeader>Offset</Table.ColumnHeader>
              <Table.ColumnHeader>Time (UTC)</Table.ColumnHeader>
              <Table.ColumnHeader>User</Table.ColumnHeader>
              <Table.ColumnHeader>Client IP</Table.ColumnHeader>
              <Table.ColumnHeader>Type</Table.ColumnHeader>
              <Table.ColumnHeader>Detail</Table.ColumnHeader>
            </Table.Row>
          </Table.Header>
          <Table.Body>
            {events.map((e) => (
              <Table.Row key={e.id}>
                <Table.Cell color="fg.muted" whiteSpace="nowrap">
                  {fmtOffset(e.t - t0)}
                </Table.Cell>
                <Table.Cell whiteSpace="nowrap">{fmtStamp(e.t)}</Table.Cell>
                <Table.Cell>{e.user || '—'}</Table.Cell>
                <Table.Cell>{e.ip || '—'}</Table.Cell>
                <Table.Cell>
                  <Badge colorPalette={TYPE_PALETTE[e.type] || 'gray'} variant="surface">
                    {e.type}
                  </Badge>
                </Table.Cell>
                <Table.Cell color="fg.muted" maxW="xs" truncate title={detail(e)}>
                  {detail(e)}
                </Table.Cell>
              </Table.Row>
            ))}
          </Table.Body>
        </Table.Root>
      </Table.ScrollArea>
      {total > events.length && (
        <Text fontSize="sm" color="fg.muted">
          Showing the first {events.length} of {fmtNum(total)} events.
        </Text>
      )}
    </Stack>
  )
}

function Notes({ alertId, initial }) {
  const { updateAlert } = useApp()
  const [text, setText] = useState(initial)
  const [saved, setSaved] = useState(null) // null | 'saving' | 'saved'
  const timer = useRef(null)
  const latest = useRef(initial)

  useEffect(() => {
    setText(initial)
    latest.current = initial
    setSaved(null)
  }, [alertId, initial])

  const flush = useCallback(
    async (value) => {
      if (value === latest.current) return
      latest.current = value
      setSaved('saving')
      await updateAlert(alertId, { note: value })
      setSaved('saved')
    },
    [alertId, updateAlert]
  )

  useEffect(() => () => clearTimeout(timer.current), [])

  return (
    <Stack gap="1">
      <Textarea
        value={text}
        onChange={(e) => {
          setText(e.target.value)
          clearTimeout(timer.current)
          const v = e.target.value
          timer.current = setTimeout(() => flush(v), 700)
        }}
        onBlur={() => {
          clearTimeout(timer.current)
          flush(text)
        }}
        placeholder="What did you find? Who did you ask? Notes stay with the case and appear in the exported report."
        aria-label="Analyst notes"
        minH="28"
      />
      <Text fontSize="sm" color="fg.muted" textAlign="end" minH="5">
        {saved === 'saving' ? 'Saving…' : saved === 'saved' ? 'Saved' : ''}
      </Text>
    </Stack>
  )
}

export function AlertDetail({ alertId, refreshKey }) {
  const { updateAlert, explain } = useApp()
  const nav = useNavigate()
  const [data, setData] = useState(null)
  const [error, setError] = useState(null)

  const load = useCallback(async () => {
    try {
      setData(await api.getAlert(alertId))
      setError(null)
    } catch (err) {
      setError(err.message)
    }
  }, [alertId])

  useEffect(() => {
    setData(null)
    load()
  }, [load, refreshKey])

  // when a background explanation lands for this alert, pick it up
  useEffect(() => {
    if (explain && (explain.alertId === alertId || explain.done === explain.total)) load()
  }, [explain, alertId, load])

  if (error)
    return (
      <Box p="6" color="fg.muted">
        {error}
      </Box>
    )
  if (!data) return null
  const { alert, events, explanation, related } = data
  const rule = RULE_BY_ID[alert.ruleId]

  return (
    <Stack key={alertId} gap="5" p="6">
      <Stack gap="2">
        <HStack gap="2">
          <SeverityBadge severity={alert.severity} />
          <StatusBadge status={alert.status} />
          <Text fontSize="sm" color="fg.muted">
            {alert.ruleId} · {ruleName(alert.ruleId)}
          </Text>
        </HStack>
        <Heading size="xl">{alert.title}</Heading>
        <HStack gap="4" wrap="wrap" fontSize="sm" color="fg.muted">
          <Text>{fmtRange(alert.firstT, alert.lastT)} UTC</Text>
          {alert.subject && <Text>Subject: {alert.subject}</Text>}
          <Text>
            {fmtNum(alert.evidenceTotal)} {alert.evidenceTotal === 1 ? 'event' : 'events'}
          </Text>
        </HStack>
      </Stack>

      <HStack gap="3">
        <Text fontSize="sm" fontWeight="medium">
          Status
        </Text>
        <SegmentGroup.Root
          size="sm"
          value={alert.status}
          onValueChange={(e) => updateAlert(alert.id, { status: e.value }).then(load)}
        >
          <SegmentGroup.Indicator />
          <SegmentGroup.Items items={STATUS_ITEMS} />
        </SegmentGroup.Root>
        <Text fontSize="xs" color="fg.muted">
          Shortcuts 1 / 2 / 3
        </Text>
      </HStack>

      {alert.incident != null && (
        <Alert.Root status="info" variant="surface">
          <Alert.Indicator />
          <Alert.Content>
            <Alert.Title>Part of incident {alert.incident}</Alert.Title>
            <Alert.Description>
              These alerts share evidence or the same subject close in time:
              <HStack mt="2" gap="2" wrap="wrap">
                {related.map((r) => (
                  <Button
                    key={r.id}
                    size="xs"
                    variant="outline"
                    onClick={() => nav(`/alerts/${r.id}`)}
                  >
                    {r.ruleId}
                    <StatusBadge status={r.status} size="xs" />
                  </Button>
                ))}
              </HStack>
            </Alert.Description>
          </Alert.Content>
        </Alert.Root>
      )}

      <Section title="What the rule saw">
        <Text>{alert.summary}</Text>
      </Section>

      <Section title="Why it may matter">
        <Explanation alertId={alert.id} explanation={explanation} onChanged={load} />
      </Section>

      <Section title="What to verify next">
        <Checklist alertId={alert.id} items={rule?.verify ?? []} />
      </Section>

      <Section title="Evidence">
        <Evidence events={events} total={alert.evidenceTotal} />
      </Section>

      <Section title="Your notes">
        <Notes alertId={alert.id} initial={alert.note} />
      </Section>
    </Stack>
  )
}
