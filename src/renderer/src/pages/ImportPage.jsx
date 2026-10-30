import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  Alert,
  Badge,
  Box,
  Button,
  Card,
  CloseButton,
  Dialog,
  Heading,
  HStack,
  IconButton,
  Portal,
  Progress,
  SimpleGrid,
  Spinner,
  Stack,
  Stat,
  Table,
  Text
} from '@chakra-ui/react'
import { Check, FileUp, Sparkles, Trash2 } from 'lucide-react'
import { api } from '../lib/api.js'
import { useApp } from '../state/AppState.jsx'
import { PageHeader } from '../components/common.jsx'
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
    note: 'When it happened, read as UTC if no zone is given'
  },
  { name: 'User', need: 'required', note: 'Account name' },
  { name: 'ClientIP', need: 'required', note: 'Source address' },
  {
    name: 'EventType',
    need: 'required',
    note: 'Login failed / login success, connection, file access, shutdown…'
  },
  { name: 'DestinationPort', need: 'optional', note: 'Unlocks the port scan rule (R3)' },
  { name: 'Location', need: 'optional', note: 'Unlocks the location change rule (R5)' },
  { name: 'FilePath', need: 'optional', note: 'Unlocks the restricted file rule (R7)' },
  { name: 'Service, Message', need: 'optional', note: 'Shown as context in the evidence' }
]

function StepIcon({ state }) {
  if (state === 'done')
    return (
      <Box color="green.fg" display="flex">
        <Check size={18} />
      </Box>
    )
  if (state === 'active') return <Spinner size="sm" color="blue.solid" />
  return <Box boxSize="4" rounded="full" borderWidth="2px" borderColor="border.emphasized" />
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
    <Card.Root>
      <Card.Body gap="4">
        <Progress.Root
          value={run.phase === 'done' ? 100 : null}
          size="sm"
          colorPalette="blue"
          striped={run.phase === 'running'}
          animated={run.phase === 'running'}
        >
          <Progress.Track>
            <Progress.Range />
          </Progress.Track>
        </Progress.Root>

        <Stack gap="3">
          {STAGES.map((s, i) => {
            const state = run.phase === 'done' || i < at ? 'done' : i === at ? 'active' : 'pending'
            return (
              <HStack key={s.key} gap="3" opacity={state === 'pending' ? 0.5 : 1}>
                <StepIcon state={state} />
                <Text flex="1" fontWeight={state === 'active' ? 'semibold' : undefined}>
                  {s.label}
                </Text>
                <Text fontSize="sm" color="fg.muted">
                  {dur[s.key] != null ? fmtSpan(dur[s.key]) : ''}
                </Text>
              </HStack>
            )
          })}
          {run.phase === 'done' && (
            <Stack gap="2">
              <HStack gap="3">
                <StepIcon state={explain ? 'active' : 'done'} />
                <Text flex="1" fontWeight={explain ? 'semibold' : undefined}>
                  Writing explanations
                </Text>
                <Text fontSize="sm" color="fg.muted">
                  {explain ? `${explain.done} / ${explain.total}` : ''}
                </Text>
              </HStack>
              {explain && (
                <Progress.Root value={(explain.done / explain.total) * 100} size="xs" ml="7">
                  <Progress.Track>
                    <Progress.Range />
                  </Progress.Track>
                </Progress.Root>
              )}
            </Stack>
          )}
        </Stack>
      </Card.Body>
    </Card.Root>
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
      size="lg"
      lazyMount
      unmountOnExit
    >
      <Portal>
        <Dialog.Backdrop />
        <Dialog.Positioner>
          <Dialog.Content>
            <Dialog.Header>
              <Dialog.Title>Rejected rows</Dialog.Title>
            </Dialog.Header>
            <Dialog.Body>
              <Text color="fg.muted" mb="4">
                These rows could not be used and were left out. Everything else in the file was
                imported.
                {count > rows.length
                  ? ` Showing the first ${fmtNum(rows.length)} of ${fmtNum(count)}.`
                  : ''}
              </Text>
              <Table.Root size="sm">
                <Table.Header>
                  <Table.Row>
                    <Table.ColumnHeader>Row</Table.ColumnHeader>
                    <Table.ColumnHeader>Reason</Table.ColumnHeader>
                  </Table.Row>
                </Table.Header>
                <Table.Body>
                  {rows.map((r) => (
                    <Table.Row key={r.rowNumber}>
                      <Table.Cell>{r.rowNumber}</Table.Cell>
                      <Table.Cell>{r.reason}</Table.Cell>
                    </Table.Row>
                  ))}
                </Table.Body>
              </Table.Root>
            </Dialog.Body>
            <Dialog.Footer>
              <Dialog.ActionTrigger asChild>
                <Button variant="outline">Close</Button>
              </Dialog.ActionTrigger>
            </Dialog.Footer>
            <Dialog.CloseTrigger asChild>
              <CloseButton size="sm" />
            </Dialog.CloseTrigger>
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
    <Stack gap="4">
      <SimpleGrid columns={{ base: 2, lg: 4 }} gap="4">
        {stats.map((s) => (
          <Card.Root key={s.label} size="sm">
            <Card.Body>
              <Stat.Root>
                <Stat.Label>{s.label}</Stat.Label>
                <Stat.ValueText>{s.value}</Stat.ValueText>
                {s.action && (
                  <Button
                    variant="plain"
                    size="xs"
                    px="0"
                    justifyContent="flex-start"
                    onClick={s.action}
                  >
                    View rows
                  </Button>
                )}
              </Stat.Root>
            </Card.Body>
          </Card.Root>
        ))}
      </SimpleGrid>

      {r.skippedRules.length > 0 && (
        <Alert.Root status="warning">
          <Alert.Indicator />
          <Alert.Content>
            <Alert.Title>Some rules could not run on this file</Alert.Title>
            <Alert.Description>
              {r.skippedRules.map((s) => (
                <Text key={s.rule}>
                  {s.rule}: {s.reason}
                </Text>
              ))}
              <Text mt="1">They were skipped instead of being treated as “all clear”.</Text>
            </Alert.Description>
          </Alert.Content>
        </Alert.Root>
      )}

      <HStack gap="3">
        <Button
          colorPalette="blue"
          onClick={() => {
            setActive(r.importId)
            nav('/')
          }}
        >
          Open the overview
        </Button>
        {r.alertCount > 0 && (
          <Button variant="outline" onClick={() => nav('/alerts')}>
            Go to the alerts
          </Button>
        )}
      </HStack>

      <RejectedDialog
        importId={r.importId}
        count={r.rejectedCount}
        open={showRejected}
        onClose={() => setShowRejected(false)}
      />
    </Stack>
  )
}

function History() {
  const { imports, activeId, setActive, removeImport } = useApp()
  const nav = useNavigate()
  const [target, setTarget] = useState(null) // the import awaiting delete confirmation
  if (!imports?.length) return null
  return (
    <>
      <Card.Root>
        <Card.Header>
          <Card.Title>Earlier cases</Card.Title>
          <Card.Description>
            {plural(imports.length, 'case')} stored on this computer
          </Card.Description>
        </Card.Header>
        <Card.Body>
          <Table.Root size="sm">
            <Table.Header>
              <Table.Row>
                <Table.ColumnHeader>File</Table.ColumnHeader>
                <Table.ColumnHeader>Imported (UTC)</Table.ColumnHeader>
                <Table.ColumnHeader textAlign="end">Rows</Table.ColumnHeader>
                <Table.ColumnHeader textAlign="end">Alerts</Table.ColumnHeader>
                <Table.ColumnHeader />
              </Table.Row>
            </Table.Header>
            <Table.Body>
              {imports.map((i) => (
                <Table.Row key={i.id}>
                  <Table.Cell>
                    <HStack gap="2">
                      <Text>{i.filename}</Text>
                      {i.id === activeId && (
                        <Badge colorPalette="blue" variant="subtle">
                          Open
                        </Badge>
                      )}
                    </HStack>
                  </Table.Cell>
                  <Table.Cell color="fg.muted">{fmtImported(i.importedAt)}</Table.Cell>
                  <Table.Cell textAlign="end">{fmtNum(i.rowCount)}</Table.Cell>
                  <Table.Cell textAlign="end">
                    <Badge colorPalette={i.criticalCount ? 'red' : 'gray'}>{i.alertCount}</Badge>
                  </Table.Cell>
                  <Table.Cell>
                    <HStack gap="1" justify="flex-end">
                      <Button
                        size="xs"
                        variant="outline"
                        onClick={() => {
                          setActive(i.id)
                          nav('/')
                        }}
                      >
                        Open
                      </Button>
                      <IconButton
                        size="xs"
                        variant="ghost"
                        colorPalette="red"
                        aria-label={`Delete ${i.filename}`}
                        onClick={() => setTarget(i)}
                      >
                        <Trash2 size={14} />
                      </IconButton>
                    </HStack>
                  </Table.Cell>
                </Table.Row>
              ))}
            </Table.Body>
          </Table.Root>
        </Card.Body>
      </Card.Root>

      <Dialog.Root
        role="alertdialog"
        open={!!target}
        onOpenChange={(e) => !e.open && setTarget(null)}
        placement="center"
        lazyMount
        unmountOnExit
      >
        <Portal>
          <Dialog.Backdrop />
          <Dialog.Positioner>
            <Dialog.Content>
              <Dialog.Header>
                <Dialog.Title>Delete this case?</Dialog.Title>
              </Dialog.Header>
              <Dialog.Body>
                <Text>
                  {target?.filename} and its alerts, notes and explanations will be removed from
                  this computer. This cannot be undone.
                </Text>
              </Dialog.Body>
              <Dialog.Footer>
                <Dialog.ActionTrigger asChild>
                  <Button variant="outline">Cancel</Button>
                </Dialog.ActionTrigger>
                <Button
                  colorPalette="red"
                  onClick={() => {
                    removeImport(target.id)
                    setTarget(null)
                  }}
                >
                  Delete
                </Button>
              </Dialog.Footer>
            </Dialog.Content>
          </Dialog.Positioner>
        </Portal>
      </Dialog.Root>
    </>
  )
}

export default function ImportPage() {
  const { run, startImport, resetRun } = useApp()
  const busy = run.phase === 'running'

  const title =
    run.phase === 'done' ? 'Analysis complete' : busy ? 'Reading your logs…' : 'Import logs'

  return (
    <Stack gap="6" p="6" maxW="5xl">
      <PageHeader
        title={title}
        description={
          run.phase === 'idle'
            ? 'Bring in a CSV of security logs. It is read and analysed on this computer.'
            : undefined
        }
      />

      {run.phase === 'idle' && (
        <>
          <Stack
            align="center"
            textAlign="center"
            gap="3"
            py="12"
            px="6"
            borderWidth="2px"
            borderStyle="dashed"
            rounded="lg"
            bg="bg.subtle"
          >
            <FileUp size={32} />
            <Heading size="lg">Drop a CSV file anywhere in this window</Heading>
            <Text color="fg.muted">Nothing is uploaded.</Text>
            <HStack gap="3" mt="2">
              <Button colorPalette="blue" onClick={() => startImport('dialog')}>
                <FileUp size={16} />
                Choose a file
              </Button>
              <Button variant="outline" onClick={() => startImport('sample')}>
                <Sparkles size={16} />
                Use the sample dataset
              </Button>
            </HStack>
          </Stack>

          <Card.Root>
            <Card.Header>
              <Card.Title>What the file needs</Card.Title>
              <Card.Description>Header names are matched loosely</Card.Description>
            </Card.Header>
            <Card.Body>
              <Table.Root size="sm">
                <Table.Body>
                  {COLUMNS.map((c) => (
                    <Table.Row key={c.name}>
                      <Table.Cell fontWeight="medium">{c.name}</Table.Cell>
                      <Table.Cell>
                        <Badge colorPalette={c.need === 'required' ? 'blue' : 'gray'}>
                          {c.need}
                        </Badge>
                      </Table.Cell>
                      <Table.Cell color="fg.muted">{c.note}</Table.Cell>
                    </Table.Row>
                  ))}
                </Table.Body>
              </Table.Root>
            </Card.Body>
          </Card.Root>
        </>
      )}

      {(busy || run.phase === 'done') && <Tracker />}
      {run.phase === 'done' && <Result />}

      {run.phase === 'error' && (
        <Alert.Root status="error">
          <Alert.Indicator />
          <Alert.Content>
            <Alert.Title>That file could not be imported</Alert.Title>
            <Alert.Description>
              {run.error} Nothing was saved. Fix the file and try again.
            </Alert.Description>
          </Alert.Content>
          <Button size="sm" variant="outline" onClick={resetRun}>
            Try another file
          </Button>
        </Alert.Root>
      )}

      {run.phase === 'done' && (
        <Box>
          <Button variant="ghost" size="sm" onClick={resetRun}>
            Import another file
          </Button>
        </Box>
      )}

      <History />
    </Stack>
  )
}
