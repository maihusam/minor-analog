import { useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Box, chakra, Dialog, Flex, Portal, Text } from '@chakra-ui/react'
import { useTheme } from 'next-themes'
import { CornerDownLeft, FileDown, FileUp, Moon, Search, Sparkles } from 'lucide-react'
import { useApp } from '../state/AppState.jsx'
import { exportReport } from '../lib/actions.js'
import { Kbd, SeverityMark } from './ui.jsx'
import { NAV } from '../lib/nav.js'
import { fmtImported, fmtNum } from '../lib/format.js'

export function CommandPalette({ open, onClose }) {
  const { alerts, imports, activeId, setActive, startImport, toast } = useApp()
  const nav = useNavigate()
  const { resolvedTheme, setTheme } = useTheme()
  const [query, setQuery] = useState('')
  const [index, setIndex] = useState(0)
  const listRef = useRef(null)

  useEffect(() => {
    if (open) {
      setQuery('')
      setIndex(0)
    }
  }, [open])

  const all = useMemo(() => {
    const go = (fn) => () => {
      onClose()
      fn()
    }
    const list = [
      ...NAV.map((n) => ({
        group: 'Go to',
        id: `nav-${n.to}`,
        label: n.label,
        Icon: n.icon,
        hint: `Ctrl ${n.keys}`,
        run: go(() => nav(n.to))
      })),
      {
        group: 'Actions',
        id: 'import',
        label: 'Import a log file…',
        Icon: FileUp,
        hint: 'Ctrl O',
        run: go(() => {
          nav('/import')
          startImport('dialog')
        })
      },
      {
        group: 'Actions',
        id: 'sample',
        label: 'Analyse the sample dataset',
        Icon: Sparkles,
        keywords: 'demo example',
        run: go(() => {
          nav('/import')
          startImport('sample')
        })
      },
      {
        group: 'Actions',
        id: 'report',
        label: 'Export report as PDF or HTML',
        Icon: FileDown,
        keywords: 'save print',
        run: go(() => exportReport(activeId, toast))
      },
      {
        group: 'Actions',
        id: 'theme',
        label: resolvedTheme === 'light' ? 'Switch to dark theme' : 'Switch to light theme',
        Icon: Moon,
        keywords: 'dark light mode appearance',
        run: go(() => setTheme(resolvedTheme === 'light' ? 'dark' : 'light'))
      },
      ...alerts.map((a) => ({
        group: 'Alerts',
        id: `alert-${a.id}`,
        label: a.title,
        sub: `${a.ruleId} · ${a.subject || ''}`,
        severity: a.severity,
        keywords: `${a.summary} ${a.status}`,
        run: go(() => nav(`/alerts/${a.id}`))
      })),
      ...(imports || [])
        .filter((i) => i.id !== activeId)
        .map((i) => ({
          group: 'Switch case',
          id: `imp-${i.id}`,
          label: i.filename,
          sub: `${fmtImported(i.importedAt)} · ${fmtNum(i.rowCount)} rows`,
          run: go(() => setActive(i.id))
        }))
    ]
    return list
  }, [
    alerts,
    imports,
    activeId,
    resolvedTheme,
    nav,
    onClose,
    setActive,
    setTheme,
    startImport,
    toast
  ])

  const shown = useMemo(() => {
    const tokens = query.toLowerCase().split(/\s+/).filter(Boolean)
    if (!tokens.length) {
      let alertCount = 0
      return all.filter((i) => i.group !== 'Alerts' || ++alertCount <= 5)
    }
    return all
      .filter((i) => {
        const hay = `${i.label} ${i.sub || ''} ${i.group} ${i.keywords || ''}`.toLowerCase()
        return tokens.every((t) => hay.includes(t))
      })
      .slice(0, 40)
  }, [all, query])

  useEffect(() => setIndex(0), [query])
  useEffect(() => {
    listRef.current?.querySelector('[data-active="true"]')?.scrollIntoView({ block: 'nearest' })
  }, [index, shown])

  const onKey = (e) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault()
      setIndex((i) => Math.min(i + 1, shown.length - 1))
    } else if (e.key === 'ArrowUp') {
      e.preventDefault()
      setIndex((i) => Math.max(i - 1, 0))
    } else if (e.key === 'Enter') {
      e.preventDefault()
      shown[index]?.run()
    }
  }

  let lastGroup = null
  return (
    <Dialog.Root
      open={open}
      onOpenChange={(e) => !e.open && onClose()}
      placement="top"
      motionPreset="slide-in-top"
      lazyMount
      unmountOnExit
    >
      <Portal>
        <Dialog.Backdrop bg="blackAlpha.600" />
        <Dialog.Positioner>
          <Dialog.Content
            mt="12vh"
            w="640px"
            maxW="92vw"
            bg="lg.raised"
            borderWidth="1px"
            borderColor="lg.lineStrong"
            rounded="xl"
            boxShadow="0 30px 80px rgba(0,0,0,.5)"
            overflow="hidden"
            color="fg"
          >
            <Dialog.Title
              position="absolute"
              w="1px"
              h="1px"
              overflow="hidden"
              style={{ clip: 'rect(0 0 0 0)' }}
            >
              Command palette
            </Dialog.Title>
            <Flex
              align="center"
              gap="12px"
              px="18px"
              h="54px"
              borderBottomWidth="1px"
              borderColor="lg.line"
            >
              <Search size={17} />
              <chakra.input
                autoFocus
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                onKeyDown={onKey}
                placeholder="Search alerts, pages and actions"
                aria-label="Search"
                flex="1"
                bg="transparent"
                outline="none"
                fontSize="16px"
                _placeholder={{ color: 'fg.subtle' }}
              />
              <Kbd>Esc</Kbd>
            </Flex>
            <Box ref={listRef} maxH="min(52vh, 440px)" overflowY="auto" py="6px" role="listbox">
              {shown.length === 0 && (
                <Text p="26px" textAlign="center" color="fg.muted" fontSize="14px">
                  Nothing matches “{query}”.
                </Text>
              )}
              {shown.map((item, i) => {
                const header = item.group !== lastGroup
                lastGroup = item.group
                const on = i === index
                return (
                  <Box key={item.id}>
                    {header && (
                      <Text
                        px="18px"
                        pt="10px"
                        pb="4px"
                        fontFamily="mono"
                        fontSize="10.5px"
                        letterSpacing="0.1em"
                        textTransform="uppercase"
                        color="fg.subtle"
                      >
                        {item.group}
                      </Text>
                    )}
                    <chakra.button
                      role="option"
                      aria-selected={on}
                      data-active={on}
                      onMouseMove={() => setIndex(i)}
                      onClick={item.run}
                      w="calc(100% - 12px)"
                      mx="6px"
                      display="flex"
                      alignItems="center"
                      gap="12px"
                      px="12px"
                      py="9px"
                      rounded="md"
                      textAlign="left"
                      bg={on ? 'lg.sunken' : 'transparent'}
                    >
                      <Box
                        w="16px"
                        display="flex"
                        justifyContent="center"
                        color={on ? 'fg' : 'fg.muted'}
                      >
                        {item.severity ? (
                          <SeverityMark severity={item.severity} size={11} />
                        ) : item.Icon ? (
                          <item.Icon size={15} strokeWidth={1.7} />
                        ) : null}
                      </Box>
                      <Box flex="1" minW="0">
                        <Text fontSize="14px" truncate>
                          {item.label}
                        </Text>
                        {item.sub && (
                          <Text fontFamily="mono" fontSize="11.5px" color="fg.subtle" truncate>
                            {item.sub}
                          </Text>
                        )}
                      </Box>
                      {item.hint && (
                        <Text fontFamily="mono" fontSize="11px" color="fg.subtle">
                          {item.hint}
                        </Text>
                      )}
                      {on && <CornerDownLeft size={13} />}
                    </chakra.button>
                  </Box>
                )
              })}
            </Box>
            <Flex
              gap="18px"
              px="18px"
              h="36px"
              align="center"
              borderTopWidth="1px"
              borderColor="lg.line"
              fontSize="12px"
              color="fg.subtle"
            >
              <Flex gap="6px" align="center">
                <Kbd>↑</Kbd>
                <Kbd>↓</Kbd> move
              </Flex>
              <Flex gap="6px" align="center">
                <Kbd>↵</Kbd> open
              </Flex>
              <Flex gap="6px" align="center">
                <Kbd>Esc</Kbd> close
              </Flex>
            </Flex>
          </Dialog.Content>
        </Dialog.Positioner>
      </Portal>
    </Dialog.Root>
  )
}
