import { useState } from 'react'
import { NavLink, useLocation, useNavigate } from 'react-router-dom'
import {
  Badge,
  Box,
  Button,
  Checkbox,
  Code,
  Flex,
  Heading,
  HStack,
  IconButton,
  Kbd,
  Menu,
  Popover,
  Portal,
  RadioGroup,
  Spacer,
  Spinner,
  Stack,
  Status,
  Text
} from '@chakra-ui/react'
import { useTheme } from 'next-themes'
import {
  Check,
  ChevronsUpDown,
  FileUp,
  Moon,
  RotateCw,
  Search,
  ShieldCheck,
  Sun
} from 'lucide-react'
import { api } from '../lib/api.js'
import { NAV } from '../lib/nav.js'
import { useApp } from '../state/AppState.jsx'
import { fmtImported, fmtNum } from '../lib/format.js'

export function Sidebar() {
  const { alerts } = useApp()
  const { pathname } = useLocation()
  const { resolvedTheme, setTheme } = useTheme()
  const dark = resolvedTheme === 'dark'
  const openNew = alerts.filter(
    (a) => a.status === 'new' && (a.severity === 'critical' || a.severity === 'high')
  ).length

  return (
    <Flex
      as="nav"
      aria-label="Main"
      direction="column"
      w="60"
      flex="none"
      bg="bg.subtle"
      borderRightWidth="1px"
    >
      <HStack gap="2" px="5" h="14" borderBottomWidth="1px">
        <ShieldCheck size={22} />
        <Heading size="md">LogGuard</Heading>
      </HStack>

      <Stack gap="1" p="3" flex="1">
        {NAV.map(({ to, label, icon: Icon, end }) => {
          const active = end ? pathname === to : pathname.startsWith(to)
          return (
            <Button
              key={to}
              asChild
              variant={active ? 'subtle' : 'ghost'}
              colorPalette={active ? 'blue' : 'gray'}
              justifyContent="flex-start"
              w="full"
            >
              <NavLink to={to} aria-current={active ? 'page' : undefined}>
                <Icon size={16} />
                {label}
                {to === '/alerts' && openNew > 0 && (
                  <Badge colorPalette="red" variant="solid" ml="auto">
                    {openNew}
                  </Badge>
                )}
              </NavLink>
            </Button>
          )
        })}
      </Stack>

      <HStack p="3" borderTopWidth="1px" justify="space-between">
        <Text fontSize="sm" color="fg.muted">
          {dark ? 'Dark mode' : 'Light mode'}
        </Text>
        <IconButton
          aria-label={dark ? 'Switch to light theme' : 'Switch to dark theme'}
          variant="ghost"
          size="sm"
          onClick={() => setTheme(dark ? 'light' : 'dark')}
        >
          {dark ? <Sun size={16} /> : <Moon size={16} />}
        </IconButton>
      </HStack>
    </Flex>
  )
}

function ImportSelector() {
  const { imports, active, setActive } = useApp()
  const nav = useNavigate()

  return (
    <Menu.Root
      positioning={{ placement: 'bottom-start' }}
      onSelect={({ value }) => {
        if (value === 'import') nav('/import')
        else setActive(Number(value))
      }}
    >
      <Menu.Trigger asChild>
        <Button variant="outline" size="sm" maxW="md">
          <Text color="fg.muted">Case</Text>
          <Text truncate fontWeight="medium">
            {active ? active.filename : 'No file imported'}
          </Text>
          {active && (
            <Text color="fg.muted" whiteSpace="nowrap">
              {fmtNum(active.rowCount)} rows
            </Text>
          )}
          <ChevronsUpDown size={14} />
        </Button>
      </Menu.Trigger>
      <Portal>
        <Menu.Positioner>
          <Menu.Content minW="80" maxH="80" overflowY="auto">
            {(imports || []).map((i) => (
              <Menu.Item key={i.id} value={String(i.id)}>
                <Box w="4">{i.id === active?.id && <Check size={14} />}</Box>
                <Box flex="1" minW="0">
                  <Text truncate>{i.filename}</Text>
                  <Text fontSize="xs" color="fg.muted">
                    {fmtImported(i.importedAt)} UTC · {fmtNum(i.rowCount)} rows
                  </Text>
                </Box>
                <Badge colorPalette={i.criticalCount ? 'red' : 'gray'}>{i.alertCount}</Badge>
              </Menu.Item>
            ))}
            {imports && imports.length === 0 && (
              <Text p="3" fontSize="sm" color="fg.muted">
                Nothing imported yet.
              </Text>
            )}
            <Menu.Separator />
            <Menu.Item value="import">
              <FileUp size={14} />
              Import another file
            </Menu.Item>
          </Menu.Content>
        </Menu.Positioner>
      </Portal>
    </Menu.Root>
  )
}

function OllamaPopover() {
  const { ollama, settings, saveSettings, activeId, refreshOllama, toast, explain } = useApp()
  const [busy, setBusy] = useState(false)

  let label = 'Checking Ollama'
  let color = 'gray'
  if (ollama) {
    if (!ollama.running) {
      label = 'Ollama offline'
      color = 'red'
    } else if (!ollama.modelInstalled) {
      label = 'Model missing'
      color = 'orange'
    } else {
      label = `Ollama · ${ollama.model}`
      color = 'green'
    }
  }

  const regenerate = async () => {
    setBusy(true)
    try {
      const res = await api.startExplain(activeId, true)
      toast({
        title: res.started ? 'Rewriting explanations' : 'Already running',
        body: `${res.total} alerts with ${settings?.model}`,
        tone: 'info'
      })
    } catch (err) {
      toast({ title: 'Could not start', body: err.message, tone: 'error' })
    } finally {
      setBusy(false)
    }
  }

  return (
    <Popover.Root
      positioning={{ placement: 'bottom-end' }}
      lazyMount
      unmountOnExit
      onOpenChange={(e) => e.open && refreshOllama()}
    >
      <Popover.Trigger asChild>
        <Button variant="outline" size="sm">
          {explain ? (
            <>
              <Spinner size="xs" />
              Explaining {explain.done}/{explain.total}
            </>
          ) : (
            <>
              <Status.Root colorPalette={color} size="sm">
                <Status.Indicator />
              </Status.Root>
              {label}
            </>
          )}
        </Button>
      </Popover.Trigger>
      <Portal>
        <Popover.Positioner>
          <Popover.Content w="sm">
            <Popover.Arrow />
            <Popover.Body>
              <Stack gap="4">
                <Box>
                  <Popover.Title fontWeight="semibold">Local model</Popover.Title>
                  <Text fontSize="sm" color="fg.muted" mt="1">
                    Rules decide what is suspicious. The model only writes the plain-language
                    explanation, and everything stays on this machine.
                  </Text>
                </Box>

                {!ollama?.running ? (
                  <Text fontSize="sm" color="fg.error">
                    Ollama is not running. Start it with <Code>ollama serve</Code>. Alerts still
                    work, with standard descriptions.
                  </Text>
                ) : ollama.models.length === 0 ? (
                  <Text fontSize="sm" color="fg.muted">
                    No models installed. Run <Code>ollama pull {settings?.model}</Code>
                  </Text>
                ) : (
                  <RadioGroup.Root
                    value={settings?.model}
                    onValueChange={(e) => saveSettings({ model: e.value })}
                    size="sm"
                  >
                    <Stack gap="2" maxH="44" overflowY="auto">
                      {ollama.models.map((m) => (
                        <RadioGroup.Item key={m.name} value={m.name}>
                          <RadioGroup.ItemHiddenInput />
                          <RadioGroup.ItemIndicator />
                          <RadioGroup.ItemText>
                            {m.name}
                            <Text as="span" color="fg.muted" ml="2">
                              {m.params || ''} {m.sizeMb ? `· ${m.sizeMb} MB` : ''}
                            </Text>
                          </RadioGroup.ItemText>
                        </RadioGroup.Item>
                      ))}
                    </Stack>
                  </RadioGroup.Root>
                )}
                {ollama?.running && !ollama.modelInstalled && ollama.models.length > 0 && (
                  <Text fontSize="sm" color="fg.warning">
                    {settings?.model} is not installed. Pick one above or run ollama pull.
                  </Text>
                )}

                <Checkbox.Root
                  checked={!!settings?.autoExplain}
                  onCheckedChange={(e) => saveSettings({ autoExplain: !!e.checked })}
                >
                  <Checkbox.HiddenInput />
                  <Checkbox.Control />
                  <Checkbox.Label>Explain alerts automatically after an import</Checkbox.Label>
                </Checkbox.Root>

                <Button
                  size="sm"
                  variant="outline"
                  disabled={busy || !activeId || !ollama?.running || !ollama?.modelInstalled}
                  onClick={regenerate}
                >
                  <RotateCw size={14} />
                  Rewrite all explanations
                </Button>
              </Stack>
            </Popover.Body>
          </Popover.Content>
        </Popover.Positioner>
      </Portal>
    </Popover.Root>
  )
}

export function TopBar({ onPalette }) {
  const isMac = typeof navigator !== 'undefined' && /Mac/i.test(navigator.platform)
  return (
    <HStack h="14" px="6" gap="3" flex="none" borderBottomWidth="1px" bg="bg">
      <ImportSelector />
      <Spacer />
      <OllamaPopover />
      <Button variant="outline" size="sm" onClick={onPalette} aria-label="Open command palette">
        <Search size={14} />
        Search
        <HStack gap="1">
          <Kbd>{isMac ? '⌘' : 'Ctrl'}</Kbd>
          <Kbd>K</Kbd>
        </HStack>
      </Button>
    </HStack>
  )
}
