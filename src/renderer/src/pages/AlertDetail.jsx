import { useCallback, useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Box, chakra, Flex, Text } from '@chakra-ui/react'
import { Bot, FileText, Link2, RotateCw } from 'lucide-react'
import { RULE_BY_ID } from '@shared/ruleMeta.js'
import { api } from '../lib/api.js'
import { useApp } from '../state/AppState.jsx'
import { Btn, Eyebrow, Segmented, SevTag, Spinner, StatusMark } from '../components/ui.jsx'
import { cv, fmtOffset, fmtRange, fmtStamp, fmtNum, ruleName, STATUS_LABEL } from '../lib/format.js'

const STATUS_OPTIONS = ['new', 'investigating', 'resolved'].map((value, i) => ({
  value,
  label: STATUS_LABEL[value],
  hint: String(i + 1),
  icon: <StatusMark status={value} size={11} />
}))

function Block({ label, children, right }) {
  return (
    <Box mt="30px">
      <Flex justify="space-between" align="center" mb="10px">
        <Eyebrow>{label}</Eyebrow>
        {right}
      </Flex>
      {children}
    </Box>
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

  return (
    <Box
      borderLeftWidth="3px"
      borderColor={ai ? 'accent.solid' : 'lg.lineStrong'}
      pl="20px"
      py="2px"
    >
      {!explanation ? (
        <Flex align="center" gap="10px" color="fg.muted" fontSize="14px" py="6px">
          {pending ? <Spinner size={14} /> : null}
          {pending ? 'Writing an explanation…' : 'No explanation yet.'}
        </Flex>
      ) : (
        <>
          <Text fontFamily="heading" fontSize="19px" lineHeight="1.55" letterSpacing="-0.003em">
            {explanation.text}
          </Text>
          <Flex align="center" gap="12px" mt="14px" wrap="wrap">
            <Flex align="center" gap="6px" color={ai ? 'accent.solid' : 'fg.subtle'}>
              {ai ? <Bot size={14} /> : <FileText size={14} />}
              <Text
                fontFamily="mono"
                fontSize="10.5px"
                fontWeight="600"
                letterSpacing="0.1em"
                textTransform="uppercase"
              >
                {ai ? 'AI-generated · advisory' : 'Standard description'}
              </Text>
            </Flex>
            {ai && (
              <Text fontFamily="mono" fontSize="11.5px" color="fg.subtle">
                {explanation.model} · {(explanation.durationMs / 1000).toFixed(1)} s
              </Text>
            )}
            {!ai && (
              <Text fontSize="12px" color="fg.subtle">
                {ollama?.running
                  ? 'The model was unavailable or its answer was unusable.'
                  : 'Ollama is not running.'}
              </Text>
            )}
            <Box flex="1" />
            {canRetry && (
              <Btn
                size="sm"
                variant="ghost"
                onClick={retry}
                disabled={busy}
                icon={busy ? <Spinner size={12} /> : <RotateCw size={13} />}
              >
                {ai ? 'Rewrite' : 'Ask the model'}
              </Btn>
            )}
          </Flex>
        </>
      )}
    </Box>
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
    <Flex direction="column">
      {items.map((text, i) => {
        const on = done.includes(i)
        return (
          <chakra.label
            key={i}
            display="flex"
            gap="12px"
            alignItems="flex-start"
            py="8px"
            borderBottomWidth="1px"
            borderColor="lg.line"
            cursor="pointer"
            _hover={{ bg: 'lg.sunken' }}
          >
            <input
              type="checkbox"
              checked={on}
              onChange={() => toggle(i)}
              style={{ marginTop: 4, accentColor: cv('accent.solid') }}
            />
            <Text
              fontSize="14px"
              color={on ? 'fg.subtle' : 'fg'}
              textDecoration={on ? 'line-through' : 'none'}
            >
              {text}
            </Text>
          </chakra.label>
        )
      })}
    </Flex>
  )
}

function Evidence({ events, total }) {
  const t0 = events[0]?.t ?? 0
  const detail = (e) => e.filePath || e.message || (e.port != null ? `port ${e.port}` : '')
  return (
    <Box borderWidth="1px" borderColor="lg.line" rounded="md" overflow="hidden">
      <Box overflowX="auto">
        <chakra.table
          w="100%"
          fontFamily="mono"
          fontSize="12px"
          css={{ borderCollapse: 'collapse' }}
        >
          <chakra.thead bg="lg.sunken">
            <tr>
              {['', 'Time (UTC)', 'User', 'Client IP', 'Type', 'Detail'].map((h, i) => (
                <chakra.th
                  key={i}
                  textAlign="left"
                  fontWeight="500"
                  fontSize="10.5px"
                  letterSpacing="0.08em"
                  textTransform="uppercase"
                  color="fg.subtle"
                  px="12px"
                  py="7px"
                  whiteSpace="nowrap"
                >
                  {h}
                </chakra.th>
              ))}
            </tr>
          </chakra.thead>
          <tbody>
            {events.map((e) => (
              <chakra.tr
                key={e.id}
                borderTopWidth="1px"
                borderColor="lg.line"
                _hover={{ bg: 'lg.sunken' }}
              >
                <chakra.td px="12px" py="6px" color="fg.subtle" whiteSpace="nowrap">
                  {fmtOffset(e.t - t0)}
                </chakra.td>
                <chakra.td px="12px" py="6px" whiteSpace="nowrap">
                  {fmtStamp(e.t)}
                </chakra.td>
                <chakra.td px="12px" py="6px" whiteSpace="nowrap">
                  {e.user || '—'}
                </chakra.td>
                <chakra.td px="12px" py="6px" whiteSpace="nowrap">
                  {e.ip || '—'}
                </chakra.td>
                <chakra.td
                  px="12px"
                  py="6px"
                  whiteSpace="nowrap"
                  color={
                    e.type === 'LOGIN_FAILED'
                      ? 'sev.critical'
                      : e.type === 'LOGIN_SUCCESS'
                        ? 'sev.medium'
                        : 'fg'
                  }
                >
                  {e.type}
                </chakra.td>
                <chakra.td
                  px="12px"
                  py="6px"
                  color="fg.muted"
                  maxW="360px"
                  truncate
                  title={detail(e)}
                >
                  {detail(e)}
                </chakra.td>
              </chakra.tr>
            ))}
          </tbody>
        </chakra.table>
      </Box>
      {total > events.length && (
        <Text
          px="12px"
          py="7px"
          fontSize="12px"
          color="fg.subtle"
          borderTopWidth="1px"
          borderColor="lg.line"
        >
          Showing the first {events.length} of {fmtNum(total)} events.
        </Text>
      )}
    </Box>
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
    <Box>
      <chakra.textarea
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
        w="100%"
        minH="96px"
        p="12px 14px"
        fontSize="14px"
        lineHeight="1.55"
        bg="lg.panel"
        borderWidth="1px"
        borderColor="lg.lineStrong"
        rounded="md"
        resize="vertical"
        _placeholder={{ color: 'fg.subtle' }}
        _focus={{ outline: 'none', borderColor: 'fg' }}
      />
      <Text fontSize="11.5px" color="fg.subtle" h="16px" mt="4px" textAlign="right">
        {saved === 'saving' ? 'Saving…' : saved === 'saved' ? 'Saved' : ''}
      </Text>
    </Box>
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
      <Box p="40px" color="fg.muted">
        {error}
      </Box>
    )
  if (!data) return null
  const { alert, events, explanation, related } = data
  const rule = RULE_BY_ID[alert.ruleId]

  return (
    <Box key={alertId} className="rise" maxW="860px" px="44px" pt="32px" pb="80px">
      <Flex align="center" gap="14px">
        <SevTag severity={alert.severity} />
        <Text fontFamily="mono" fontSize="11.5px" color="fg.subtle">
          {alert.ruleId} · {ruleName(alert.ruleId)}
        </Text>
      </Flex>
      <Text
        as="h1"
        fontFamily="heading"
        fontSize="34px"
        fontWeight="400"
        lineHeight="1.12"
        letterSpacing="-0.02em"
        mt="12px"
      >
        {alert.title}
      </Text>
      <Flex gap="18px" mt="12px" wrap="wrap" fontFamily="mono" fontSize="12px" color="fg.muted">
        <Text>{fmtRange(alert.firstT, alert.lastT)} UTC</Text>
        {alert.subject && <Text>subject: {alert.subject}</Text>}
        <Text>
          {fmtNum(alert.evidenceTotal)} {alert.evidenceTotal === 1 ? 'event' : 'events'}
        </Text>
      </Flex>

      <Flex mt="22px" align="center" gap="16px" wrap="wrap">
        <Segmented
          label="Status"
          value={alert.status}
          options={STATUS_OPTIONS}
          onChange={(status) => updateAlert(alert.id, { status }).then(load)}
        />
      </Flex>

      {alert.incident != null && (
        <Flex
          mt="18px"
          gap="12px"
          align="center"
          p="12px 14px"
          bg="accent.soft"
          borderWidth="1px"
          borderColor="accent.solid"
          borderStyle="dashed"
          rounded="md"
          wrap="wrap"
        >
          <Link2 size={15} color={cv('accent.solid')} />
          <Text fontSize="13px" fontWeight="600">
            Part of incident {alert.incident}
          </Text>
          <Text fontSize="13px" color="fg.muted">
            These alerts share evidence or the same subject close in time:
          </Text>
          {related.map((r) => (
            <chakra.button
              key={r.id}
              onClick={() => nav(`/alerts/${r.id}`)}
              display="inline-flex"
              gap="6px"
              alignItems="center"
              px="8px"
              h="24px"
              rounded="full"
              borderWidth="1px"
              borderColor="lg.lineStrong"
              bg="lg.raised"
              fontFamily="mono"
              fontSize="11.5px"
              _hover={{ borderColor: 'fg' }}
            >
              <StatusMark status={r.status} size={10} /> {r.ruleId}
            </chakra.button>
          ))}
        </Flex>
      )}

      <Block label="What the rule saw">
        <Text fontSize="16.5px" lineHeight="1.6">
          {alert.summary}
        </Text>
      </Block>

      <Block label="Why it may matter">
        <Explanation alertId={alert.id} explanation={explanation} onChanged={load} />
      </Block>

      <Block label="What to verify next">
        <Checklist alertId={alert.id} items={rule?.verify ?? []} />
      </Block>

      <Block label="Evidence">
        <Evidence events={events} total={alert.evidenceTotal} />
      </Block>

      <Block label="Your notes">
        <Notes alertId={alert.id} initial={alert.note} />
      </Block>
    </Box>
  )
}
