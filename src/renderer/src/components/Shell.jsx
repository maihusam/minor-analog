import { useState } from 'react'
import { NavLink, useNavigate } from 'react-router-dom'
import { Box, chakra, Flex, Popover, Portal, Text, Tooltip } from '@chakra-ui/react'
import { useTheme } from 'next-themes'
import { Check, ChevronDown, FileUp, Moon, RotateCw, Search, Sun } from 'lucide-react'
import { api } from '../lib/api.js'
import { NAV } from '../lib/nav.js'
import { useApp } from '../state/AppState.jsx'
import { Btn, Eyebrow, IconBtn, Kbd, Spinner } from './ui.jsx'
import { cv, fmtImported, fmtNum } from '../lib/format.js'

function Logo() {
  return (
    <svg width="26" height="26" viewBox="0 0 26 26" role="img" aria-label="LogGuard">
      <rect
        x="1.5"
        y="1.5"
        width="23"
        height="23"
        rx="5"
        fill="none"
        stroke={cv('fg')}
        strokeWidth="1.6"
      />
      <rect x="6" y="7" width="9" height="2.4" rx="1" fill={cv('fg')} />
      <rect x="6" y="11.8" width="14" height="2.4" rx="1" fill={cv('accent.solid')} />
      <rect x="6" y="16.6" width="7" height="2.4" rx="1" fill={cv('fg')} />
    </svg>
  )
}

export function Rail() {
  const { alerts } = useApp()
  const openNew = alerts.filter(
    (a) => a.status === 'new' && (a.severity === 'critical' || a.severity === 'high')
  ).length
  const { resolvedTheme, setTheme } = useTheme()
  const dark = resolvedTheme !== 'light'

  return (
    <Flex
      as="nav"
      aria-label="Main"
      direction="column"
      align="center"
      w="76px"
      flex="none"
      borderRightWidth="1px"
      borderColor="lg.line"
      bg="lg.canvas"
    >
      <Flex className="drag" h="44px" w="100%" align="center" justify="center">
        <Logo />
      </Flex>
      <Flex direction="column" gap="2px" mt="14px" w="100%" px="8px">
        {NAV.map(({ to, label, icon: Icon, end }) => (
          <Tooltip.Root key={to} openDelay={500} positioning={{ placement: 'right' }}>
            <Tooltip.Trigger asChild>
              <chakra.a asChild>
                <NavLink to={to} end={end}>
                  <Flex
                    direction="column"
                    align="center"
                    gap="4px"
                    py="9px"
                    rounded="md"
                    position="relative"
                    color="fg.subtle"
                    transition="background .12s, color .12s"
                    _hover={{ color: 'fg', bg: 'lg.sunken' }}
                    css={{
                      'a[aria-current="page"] &': { color: cv('fg'), background: cv('lg.sunken') }
                    }}
                  >
                    <Box position="relative">
                      <Icon size={19} strokeWidth={1.6} />
                      {to === '/alerts' && openNew > 0 && (
                        <Box
                          position="absolute"
                          top="-5px"
                          right="-9px"
                          minW="15px"
                          h="15px"
                          px="4px"
                          rounded="full"
                          bg="accent.solid"
                          color="accent.contrast"
                          fontFamily="mono"
                          fontSize="9.5px"
                          fontWeight="700"
                          display="flex"
                          alignItems="center"
                          justifyContent="center"
                        >
                          {openNew}
                        </Box>
                      )}
                    </Box>
                    <Text
                      fontFamily="mono"
                      fontSize="9.5px"
                      letterSpacing="0.08em"
                      textTransform="uppercase"
                    >
                      {label}
                    </Text>
                  </Flex>
                </NavLink>
              </chakra.a>
            </Tooltip.Trigger>
            <Portal>
              <Tooltip.Positioner>
                <Tooltip.Content
                  bg="fg"
                  color="fg.inverted"
                  fontSize="12px"
                  px="8px"
                  py="4px"
                  rounded="sm"
                >
                  {label}
                </Tooltip.Content>
              </Tooltip.Positioner>
            </Portal>
          </Tooltip.Root>
        ))}
      </Flex>
      <Box flex="1" />
      <Box pb="14px">
        <IconBtn
          label={dark ? 'Switch to light theme' : 'Switch to dark theme'}
          onClick={() => setTheme(dark ? 'light' : 'dark')}
        >
          {dark ? <Sun size={17} strokeWidth={1.6} /> : <Moon size={17} strokeWidth={1.6} />}
        </IconBtn>
      </Box>
    </Flex>
  )
}

const popoverContent = {
  bg: 'lg.raised',
  borderWidth: '1px',
  borderColor: 'lg.lineStrong',
  rounded: 'lg',
  boxShadow: '0 16px 40px rgba(0,0,0,.35)',
  color: 'fg',
  outline: 'none'
}

function ImportSelector() {
  const { imports, active, setActive } = useApp()
  const nav = useNavigate()
  const [open, setOpen] = useState(false)

  return (
    <Popover.Root
      open={open}
      onOpenChange={(e) => setOpen(e.open)}
      positioning={{ placement: 'bottom-start', gutter: 6 }}
      lazyMount
      unmountOnExit
    >
      <Popover.Trigger asChild>
        <chakra.button
          className="no-drag"
          display="flex"
          alignItems="center"
          gap="10px"
          h="34px"
          pl="10px"
          pr="8px"
          rounded="sm"
          borderWidth="1px"
          borderColor="transparent"
          _hover={{ bg: 'lg.sunken', borderColor: 'lg.line' }}
          maxW="460px"
          textAlign="left"
        >
          <Eyebrow>Case</Eyebrow>
          <Text fontFamily="mono" fontSize="12.5px" fontWeight="500" truncate>
            {active ? active.filename : 'No file imported'}
          </Text>
          {active && (
            <Text
              className="num"
              fontFamily="mono"
              fontSize="11.5px"
              color="fg.subtle"
              whiteSpace="nowrap"
            >
              {fmtNum(active.rowCount)} rows · {active.alertCount} alerts
            </Text>
          )}
          <ChevronDown size={14} />
        </chakra.button>
      </Popover.Trigger>
      <Portal>
        <Popover.Positioner>
          <Popover.Content w="440px" {...popoverContent}>
            <Popover.Body p="6px">
              <Box maxH="320px" overflowY="auto">
                {(imports || []).map((i) => (
                  <chakra.button
                    key={i.id}
                    w="100%"
                    textAlign="left"
                    display="flex"
                    alignItems="center"
                    gap="10px"
                    px="10px"
                    py="8px"
                    rounded="md"
                    _hover={{ bg: 'lg.sunken' }}
                    onClick={() => {
                      setActive(i.id)
                      setOpen(false)
                    }}
                  >
                    <Box w="14px" flex="none">
                      {i.id === active?.id && <Check size={14} />}
                    </Box>
                    <Box flex="1" minW="0">
                      <Text fontFamily="mono" fontSize="12.5px" truncate>
                        {i.filename}
                      </Text>
                      <Text fontSize="11.5px" color="fg.subtle">
                        {fmtImported(i.importedAt)} UTC · {fmtNum(i.rowCount)} rows
                      </Text>
                    </Box>
                    <Text
                      className="num"
                      fontFamily="mono"
                      fontSize="12px"
                      color={i.criticalCount ? 'sev.critical' : 'fg.muted'}
                    >
                      {i.alertCount}
                    </Text>
                  </chakra.button>
                ))}
                {imports && imports.length === 0 && (
                  <Text p="10px" fontSize="13px" color="fg.muted">
                    Nothing imported yet.
                  </Text>
                )}
              </Box>
              <Box borderTopWidth="1px" borderColor="lg.line" mt="6px" pt="6px">
                <Btn
                  variant="ghost"
                  size="sm"
                  w="100%"
                  justifyContent="flex-start"
                  icon={<FileUp size={14} />}
                  onClick={() => {
                    setOpen(false)
                    nav('/import')
                  }}
                >
                  Import another file
                </Btn>
              </Box>
            </Popover.Body>
          </Popover.Content>
        </Popover.Positioner>
      </Portal>
    </Popover.Root>
  )
}

function OllamaPill() {
  const { ollama, settings, saveSettings, activeId, refreshOllama, toast, explain } = useApp()
  const [busy, setBusy] = useState(false)

  let tone = 'fg.subtle'
  let label = 'Checking Ollama'
  let detail = ''
  if (ollama) {
    if (!ollama.running) {
      tone = 'sev.critical'
      label = 'Ollama offline'
    } else if (!ollama.modelInstalled) {
      tone = 'sev.high'
      label = 'Model missing'
      detail = ollama.model
    } else {
      tone = 'sev.medium'
      label = 'Ollama'
      detail = ollama.model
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
      positioning={{ placement: 'bottom-end', gutter: 6 }}
      lazyMount
      unmountOnExit
      onOpenChange={(e) => e.open && refreshOllama()}
    >
      <Popover.Trigger asChild>
        <chakra.button
          className="no-drag"
          display="flex"
          alignItems="center"
          gap="8px"
          h="30px"
          px="10px"
          rounded="full"
          borderWidth="1px"
          borderColor="lg.line"
          fontSize="12px"
          _hover={{ bg: 'lg.sunken' }}
        >
          {explain ? <Spinner size={11} /> : <Box w="8px" h="8px" rounded="full" bg={tone} />}
          <Text fontWeight="550" whiteSpace="nowrap">
            {explain ? `Explaining ${explain.done}/${explain.total}` : label}
          </Text>
          {!explain && detail && (
            <Text fontFamily="mono" fontSize="11.5px" color="fg.subtle" whiteSpace="nowrap">
              {detail}
            </Text>
          )}
        </chakra.button>
      </Popover.Trigger>
      <Portal>
        <Popover.Positioner>
          <Popover.Content w="360px" {...popoverContent}>
            <Popover.Body p="16px">
              <Eyebrow>Local model</Eyebrow>
              <Text fontSize="13px" color="fg.muted" mt="6px" lineHeight="1.5">
                Rules decide what is suspicious. The model only writes the plain-language
                explanation, and everything stays on this machine.
              </Text>

              <Box mt="14px">
                {!ollama?.running ? (
                  <Box p="10px 12px" bg="sevbg.critical" rounded="md" fontSize="12.5px">
                    Ollama is not running. Start it with{' '}
                    <chakra.code fontFamily="mono">ollama serve</chakra.code>. Alerts still work,
                    with standard descriptions.
                  </Box>
                ) : (
                  <>
                    <Eyebrow mb="6px">Model</Eyebrow>
                    <Flex direction="column" gap="2px" maxH="180px" overflowY="auto">
                      {ollama.models.length === 0 && (
                        <Text fontSize="12.5px" color="fg.muted">
                          No models installed. Run{' '}
                          <chakra.code fontFamily="mono">ollama pull {settings?.model}</chakra.code>
                        </Text>
                      )}
                      {ollama.models.map((m) => {
                        const on = m.name === settings?.model
                        return (
                          <chakra.button
                            key={m.name}
                            onClick={() => saveSettings({ model: m.name })}
                            display="flex"
                            alignItems="center"
                            gap="10px"
                            px="10px"
                            py="7px"
                            rounded="md"
                            textAlign="left"
                            bg={on ? 'lg.sunken' : 'transparent'}
                            _hover={{ bg: 'lg.sunken' }}
                          >
                            <Box w="14px">{on && <Check size={14} />}</Box>
                            <Text flex="1" fontFamily="mono" fontSize="12.5px">
                              {m.name}
                            </Text>
                            <Text fontSize="11.5px" color="fg.subtle">
                              {m.params || ''} {m.sizeMb ? `· ${m.sizeMb} MB` : ''}
                            </Text>
                          </chakra.button>
                        )
                      })}
                    </Flex>
                    {!ollama.modelInstalled && ollama.models.length > 0 && (
                      <Text mt="8px" fontSize="12px" color="sev.high">
                        {settings?.model} is not installed. Pick one above or run ollama pull.
                      </Text>
                    )}
                  </>
                )}
              </Box>

              <chakra.label
                display="flex"
                alignItems="center"
                gap="10px"
                mt="14px"
                fontSize="13px"
                cursor="pointer"
              >
                <input
                  type="checkbox"
                  checked={!!settings?.autoExplain}
                  onChange={(e) => saveSettings({ autoExplain: e.target.checked })}
                />
                Explain alerts automatically after an import
              </chakra.label>

              <Btn
                size="sm"
                mt="14px"
                w="100%"
                disabled={busy || !activeId || !ollama?.running || !ollama?.modelInstalled}
                onClick={regenerate}
                icon={<RotateCw size={13} />}
              >
                Rewrite all explanations with this model
              </Btn>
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
    <Flex
      className="drag"
      h="44px"
      flex="none"
      align="center"
      justify="space-between"
      gap="4"
      pl="14px"
      pr="150px"
      borderBottomWidth="1px"
      borderColor="lg.line"
    >
      <ImportSelector />
      <Flex align="center" gap="10px" className="no-drag">
        <OllamaPill />
        <chakra.button
          onClick={onPalette}
          display="flex"
          alignItems="center"
          gap="10px"
          h="30px"
          pl="10px"
          pr="6px"
          rounded="sm"
          borderWidth="1px"
          borderColor="lg.line"
          color="fg.subtle"
          fontSize="12.5px"
          _hover={{ bg: 'lg.sunken', color: 'fg' }}
          aria-label="Open command palette"
        >
          <Search size={14} />
          <Text>Jump to…</Text>
          <Flex gap="3px">
            <Kbd>{isMac ? '⌘' : 'Ctrl'}</Kbd>
            <Kbd>K</Kbd>
          </Flex>
        </chakra.button>
      </Flex>
    </Flex>
  )
}
