import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Box, chakra, Dialog, Flex, Grid, Portal, Text } from '@chakra-ui/react'
import { ArrowRight, Check, FileUp, Sparkles, Trash2, X } from 'lucide-react'
import { api } from '../lib/api.js'
import { useApp } from '../state/AppState.jsx'
import { Btn, Eyebrow, SectionTitle, Spinner } from '../components/ui.jsx'
import { fmtImported, fmtNum, fmtSpan, plural } from '../lib/format.js'

const STAGES = [
  { key: 'reading', label: 'Reading the file' },
  { key: 'parsing', label: 'Parsing and validating rows' },
  { key: 'detecting', label: 'Checking the eight rules' },
  { key: 'saving', label: 'Saving to the local database' }
]
const ORDER = ['reading', 'parsing', 'detecting', 'saving', 'done']

const COLUMNS = [
  {
    name: 'Timestamp',
    need: 'required',
    note: 'when it happened, read as UTC if no zone is given'
  },
  { name: 'User', need: 'required', note: 'account name' },
  { name: 'ClientIP', need: 'required', note: 'source address' },
  {
    name: 'EventType',
    need: 'required',
    note: 'login failed / login success, connection, file access, shutdown…'
  },
  { name: 'DestinationPort', need: 'optional', note: 'unlocks the port scan rule (R3)' },
  { name: 'Location', need: 'optional', note: 'unlocks the location change rule (R5)' },
  { name: 'FilePath', need: 'optional', note: 'unlocks the restricted file rule (R7)' },
  { name: 'Service, Message', need: 'optional', note: 'shown as context in the evidence' }
]

function StepMark({ state }) {
  if (state === 'done')
    return (
      <Flex
        w="22px"
        h="22px"
        rounded="full"
        bg="fg"
        color="fg.inverted"
        align="center"
        justify="center"
      >
        <Check size={13} strokeWidth={2.4} />
      </Flex>
    )
  if (state === 'active')
    return (
      <Flex w="22px" h="22px" align="center" justify="center">
        <Spinner size={18} />
      </Flex>
    )
  return <Box w="22px" h="22px" rounded="full" borderWidth="1.5px" borderColor="lg.lineStrong" />
}

function Tracker() {
  const { run, explain } = useApp()
  const result = run.result
  const at = Math.max(0, ORDER.indexOf(run.stage))
  const dur = {
    parsing: result?.timings.parseMs,
    detecting: result?.timings.detectMs,
    saving: result?.timings.saveMs
  }

  return (
    <Box>
      {STAGES.map((s, i) => {
        const state = run.phase === 'done' || i < at ? 'done' : i === at ? 'active' : 'pending'
        return (
          <Flex
            key={s.key}
            align="center"
            gap="14px"
            py="11px"
            borderBottomWidth="1px"
            borderColor="lg.line"
            opacity={state === 'pending' ? 0.5 : 1}
          >
            <StepMark state={state} />
            <Text flex="1" fontSize="15px" fontWeight={state === 'active' ? 600 : 450}>
              {s.label}
            </Text>
            <Text className="num" fontFamily="mono" fontSize="12px" color="fg.subtle">
              {dur[s.key] != null ? fmtSpan(dur[s.key]) : ''}
            </Text>
          </Flex>
        )
      })}
      {run.phase === 'done' && (
        <Flex align="center" gap="14px" py="11px" borderBottomWidth="1px" borderColor="lg.line">
          <StepMark state={explain ? 'active' : 'done'} />
          <Box flex="1">
            <Text fontSize="15px" fontWeight={explain ? 600 : 450}>
              Writing explanations
            </Text>
            {explain && (
              <Box mt="8px" h="4px" bg="lg.sunken" rounded="full" overflow="hidden" maxW="320px">
                <Box
                  h="100%"
                  bg="accent.solid"
                  style={{
                    width: `${(explain.done / explain.total) * 100}%`,
                    transition: 'width .3s'
                  }}
                />
              </Box>
            )}
          </Box>
          <Text className="num" fontFamily="mono" fontSize="12px" color="fg.subtle">
            {explain ? `${explain.done} / ${explain.total}` : ''}
          </Text>
        </Flex>
      )}
    </Box>
  )
}

function RejectedDialog({ importId, count, open, onClose }) {
  const [rows, setRows] = useState([])
  useEffect(() => {
    if (open)
      api
        .listRejected(importId)
        .then((r) => setRows(r.rows))
        .catch(() => setRows([]))
  }, [open, importId])
  return (
    <Dialog.Root
      open={open}
      onOpenChange={(e) => !e.open && onClose()}
      placement="center"
      scrollBehavior="inside"
      lazyMount
      unmountOnExit
    >
      <Portal>
        <Dialog.Backdrop bg="blackAlpha.600" />
        <Dialog.Positioner>
          <Dialog.Content
            bg="lg.raised"
            borderWidth="1px"
            borderColor="lg.lineStrong"
            rounded="xl"
            maxW="640px"
            w="92vw"
            color="fg"
            boxShadow="0 30px 80px rgba(0,0,0,.5)"
          >
            <Dialog.Header p="20px 24px 8px">
              <Dialog.Title fontFamily="heading" fontSize="24px" fontWeight="400">
                Rejected rows
              </Dialog.Title>
            </Dialog.Header>
            <Dialog.Body px="24px" pb="8px">
              <Text fontSize="13px" color="fg.muted" mb="12px">
                These rows could not be used and were left out. Everything else in the file was
                imported.
                {count > rows.length
                  ? ` Showing the first ${fmtNum(rows.length)} of ${fmtNum(count)}.`
                  : ''}
              </Text>
              <Box
                borderWidth="1px"
                borderColor="lg.line"
                rounded="md"
                maxH="46vh"
                overflowY="auto"
              >
                {rows.map((r) => (
                  <Flex
                    key={r.rowNumber}
                    gap="16px"
                    px="12px"
                    py="7px"
                    borderBottomWidth="1px"
                    borderColor="lg.line"
                    fontSize="13px"
                  >
                    <Text fontFamily="mono" color="fg.subtle" w="72px" flex="none">
                      row {r.rowNumber}
                    </Text>
                    <Text>{r.reason}</Text>
                  </Flex>
                ))}
              </Box>
            </Dialog.Body>
            <Dialog.Footer p="14px 24px 20px">
              <Btn onClick={onClose}>Close</Btn>
            </Dialog.Footer>
          </Dialog.Content>
        </Dialog.Positioner>
      </Portal>
    </Dialog.Root>
  )
}

function Result() {
  const { run, setActive } = useApp()
  const nav = useNavigate()
  const [showRejected, setShowRejected] = useState(false)
  const r = run.result
  const stats = [
    { label: 'Rows read', value: fmtNum(r.rowCount) },
    {
      label: 'Rejected',
      value: fmtNum(r.rejectedCount),
      action: r.rejectedCount ? () => setShowRejected(true) : null
    },
    { label: 'Alerts', value: fmtNum(r.alertCount) },
    { label: 'Rules skipped', value: fmtNum(r.skippedRules.length) }
  ]
  return (
    <Box className="rise" mt="26px">
      <Grid
        templateColumns="repeat(4, 1fr)"
        borderTopWidth="1px"
        borderBottomWidth="1px"
        borderColor="lg.line"
      >
        {stats.map((s, i) => (
          <Box
            key={s.label}
            py="16px"
            pl={i ? '22px' : 0}
            borderLeftWidth={i ? '1px' : 0}
            borderColor="lg.line"
          >
            <Eyebrow>{s.label}</Eyebrow>
            <Text className="num" fontFamily="heading" fontSize="36px" lineHeight="1.1" mt="4px">
              {s.value}
            </Text>
            {s.action && (
              <chakra.button
                fontSize="12px"
                color="accent.solid"
                textDecoration="underline"
                textUnderlineOffset="3px"
                onClick={s.action}
              >
                View rows
              </chakra.button>
            )}
          </Box>
        ))}
      </Grid>
      {r.skippedRules.length > 0 && (
        <Box mt="14px" p="12px 14px" bg="sevbg.high" rounded="md" fontSize="13px" lineHeight="1.55">
          <Text fontWeight="600">Some rules could not run on this file</Text>
          {r.skippedRules.map((s) => (
            <Text key={s.rule} color="fg.muted">
              {s.rule}: {s.reason}
            </Text>
          ))}
          <Text color="fg.muted" mt="4px">
            They were skipped instead of being treated as “all clear”.
          </Text>
        </Box>
      )}
      <Flex gap="12px" mt="22px">
        <Btn
          variant="primary"
          icon={<ArrowRight size={15} />}
          onClick={() => {
            setActive(r.importId)
            nav('/')
          }}
        >
          Open the overview
        </Btn>
        {r.alertCount > 0 && <Btn onClick={() => nav('/alerts')}>Go to the alerts</Btn>}
      </Flex>
      <RejectedDialog
        importId={r.importId}
        count={r.rejectedCount}
        open={showRejected}
        onClose={() => setShowRejected(false)}
      />
    </Box>
  )
}

function History() {
  const { imports, activeId, setActive, removeImport } = useApp()
  const nav = useNavigate()
  const [confirm, setConfirm] = useState(null)
  if (!imports?.length) return null
  return (
    <Box mt="54px">
      <SectionTitle sub={plural(imports.length, 'case')}>Earlier cases</SectionTitle>
      {imports.map((i) => (
        <Grid
          key={i.id}
          templateColumns="1fr 150px 90px 70px 200px"
          gap="14px"
          alignItems="center"
          py="11px"
          borderBottomWidth="1px"
          borderColor="lg.line"
          fontSize="13px"
        >
          <Flex align="center" gap="10px" minW="0">
            <Box
              w="6px"
              h="6px"
              rounded="full"
              bg={i.id === activeId ? 'accent.solid' : 'transparent'}
              flex="none"
            />
            <Text fontFamily="mono" fontSize="13px" truncate>
              {i.filename}
            </Text>
          </Flex>
          <Text color="fg.subtle" fontSize="12.5px">
            {fmtImported(i.importedAt)}
          </Text>
          <Text className="num" fontFamily="mono" textAlign="right" color="fg.muted">
            {fmtNum(i.rowCount)} rows
          </Text>
          <Text
            className="num"
            fontFamily="mono"
            textAlign="right"
            color={i.criticalCount ? 'sev.critical' : 'fg.muted'}
          >
            {i.alertCount} alerts
          </Text>
          <Flex gap="6px" justify="flex-end">
            {confirm === i.id ? (
              <>
                <Btn
                  size="sm"
                  variant="danger"
                  onClick={() => {
                    removeImport(i.id)
                    setConfirm(null)
                  }}
                >
                  Delete for good
                </Btn>
                <Btn size="sm" variant="ghost" onClick={() => setConfirm(null)}>
                  Keep
                </Btn>
              </>
            ) : (
              <>
                <Btn
                  size="sm"
                  onClick={() => {
                    setActive(i.id)
                    nav('/')
                  }}
                >
                  Open
                </Btn>
                <Btn
                  size="sm"
                  variant="ghost"
                  aria-label={`Delete ${i.filename}`}
                  onClick={() => setConfirm(i.id)}
                  icon={<Trash2 size={14} />}
                />
              </>
            )}
          </Flex>
        </Grid>
      ))}
    </Box>
  )
}

export default function ImportPage() {
  const { run, startImport, resetRun } = useApp()
  const busy = run.phase === 'running'

  return (
    <Box maxW="1000px" mx="auto" px="44px" pt="34px" pb="70px" className="rise">
      <Eyebrow>Import</Eyebrow>
      <Text
        as="h1"
        fontFamily="heading"
        fontSize="42px"
        fontWeight="400"
        letterSpacing="-0.025em"
        lineHeight="1.1"
        mt="8px"
      >
        {run.phase === 'done'
          ? 'Analysis complete.'
          : busy
            ? 'Reading your logs…'
            : 'Bring in a log file.'}
      </Text>

      {run.phase === 'idle' && (
        <>
          <Flex
            direction="column"
            align="center"
            justify="center"
            textAlign="center"
            mt="26px"
            minH="250px"
            px="30px"
            py="36px"
            borderWidth="2px"
            borderStyle="dashed"
            borderColor="lg.lineStrong"
            rounded="xl"
            bg="lg.panel"
            gap="6px"
          >
            <FileUp size={30} strokeWidth={1.3} />
            <Text fontFamily="heading" fontSize="28px" mt="8px">
              Drop a CSV file anywhere in this window
            </Text>
            <Text color="fg.muted" fontSize="14px">
              It is read and analysed on this computer. Nothing is uploaded.
            </Text>
            <Flex gap="12px" mt="18px">
              <Btn
                variant="primary"
                icon={<FileUp size={15} />}
                onClick={() => startImport('dialog')}
              >
                Choose a file
              </Btn>
              <Btn icon={<Sparkles size={15} />} onClick={() => startImport('sample')}>
                Use the sample dataset
              </Btn>
            </Flex>
          </Flex>

          <Box mt="36px">
            <SectionTitle sub="header names are matched loosely">What the file needs</SectionTitle>
            {COLUMNS.map((c) => (
              <Grid
                key={c.name}
                templateColumns="190px 90px 1fr"
                gap="14px"
                py="9px"
                borderBottomWidth="1px"
                borderColor="lg.line"
                alignItems="baseline"
              >
                <Text fontFamily="mono" fontSize="13px">
                  {c.name}
                </Text>
                <Text
                  fontFamily="mono"
                  fontSize="10.5px"
                  letterSpacing="0.1em"
                  textTransform="uppercase"
                  color={c.need === 'required' ? 'accent.solid' : 'fg.subtle'}
                >
                  {c.need}
                </Text>
                <Text fontSize="13px" color="fg.muted">
                  {c.note}
                </Text>
              </Grid>
            ))}
          </Box>
        </>
      )}

      {(busy || run.phase === 'done') && (
        <Box mt="22px">
          <Box
            h="3px"
            mb="6px"
            rounded="full"
            className={busy ? 'scanning' : undefined}
            bg={busy ? undefined : 'lg.line'}
          />
          <Tracker />
          {run.phase === 'done' && <Result />}
        </Box>
      )}

      {run.phase === 'error' && (
        <Box
          mt="26px"
          p="20px 22px"
          borderWidth="1px"
          borderColor="sev.critical"
          bg="sevbg.critical"
          rounded="lg"
          className="rise"
        >
          <Flex gap="10px" align="center" color="sev.critical">
            <X size={18} />
            <Text fontWeight="650" fontSize="15px">
              That file could not be imported
            </Text>
          </Flex>
          <Text mt="8px" fontSize="14.5px">
            {run.error}
          </Text>
          <Text mt="4px" fontSize="13px" color="fg.muted">
            Nothing was saved. Fix the file and try again.
          </Text>
          <Flex gap="10px" mt="16px">
            <Btn onClick={resetRun}>Try another file</Btn>
          </Flex>
        </Box>
      )}

      {run.phase === 'done' && (
        <Box mt="22px">
          <Btn variant="ghost" size="sm" onClick={resetRun}>
            Import another file
          </Btn>
        </Box>
      )}

      <History />
    </Box>
  )
}
