import { useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  Badge,
  Box,
  CloseButton,
  Dialog,
  Flex,
  HStack,
  Input,
  InputGroup,
  Kbd,
  Portal,
  Stack,
  Text
} from '@chakra-ui/react'
import { useTheme } from 'next-themes'
import { FileDown, FileUp, Moon, Search, Sparkles } from 'lucide-react'
import { useApp } from '../state/AppState.jsx'
import { exportReport } from '../lib/actions.js'
import { NAV } from '../lib/nav.js'
import { fmtImported, fmtNum, SEV } from '../lib/format.js'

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
      lazyMount
      unmountOnExit
    >
      <Portal>
        <Dialog.Backdrop />
        <Dialog.Positioner>
          <Dialog.Content maxW="xl">
            <Dialog.Header>
              <Dialog.Title>Search</Dialog.Title>
            </Dialog.Header>
            <Dialog.Body>
              <Stack gap="3">
                <InputGroup startElement={<Search size={16} />}>
                  <Input
                    autoFocus
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    onKeyDown={onKey}
                    placeholder="Search alerts, pages and actions"
                    aria-label="Search"
                  />
                </InputGroup>
                <Box ref={listRef} maxH="80" overflowY="auto" role="listbox">
                  {shown.length === 0 && (
                    <Text py="6" textAlign="center" color="fg.muted">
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
                            px="2"
                            pt="3"
                            pb="1"
                            fontSize="xs"
                            fontWeight="semibold"
                            color="fg.muted"
                            textTransform="uppercase"
                          >
                            {item.group}
                          </Text>
                        )}
                        <Flex
                          as="button"
                          role="option"
                          aria-selected={on}
                          data-active={on}
                          onMouseMove={() => setIndex(i)}
                          onClick={item.run}
                          w="full"
                          align="center"
                          gap="3"
                          px="2"
                          py="2"
                          rounded="md"
                          textAlign="left"
                          bg={on ? 'bg.muted' : 'transparent'}
                        >
                          <Box w="5" display="flex" justifyContent="center" color="fg.muted">
                            {item.severity ? (
                              <Badge colorPalette={SEV[item.severity].palette} size="xs">
                                {SEV[item.severity].label[0]}
                              </Badge>
                            ) : item.Icon ? (
                              <item.Icon size={16} />
                            ) : null}
                          </Box>
                          <Box flex="1" minW="0">
                            <Text truncate>{item.label}</Text>
                            {item.sub && (
                              <Text fontSize="xs" color="fg.muted" truncate>
                                {item.sub}
                              </Text>
                            )}
                          </Box>
                          {item.hint && (
                            <Text fontSize="xs" color="fg.muted">
                              {item.hint}
                            </Text>
                          )}
                        </Flex>
                      </Box>
                    )
                  })}
                </Box>
              </Stack>
            </Dialog.Body>
            <Dialog.Footer justifyContent="flex-start" color="fg.muted" fontSize="sm">
              <HStack gap="1">
                <Kbd>↑</Kbd>
                <Kbd>↓</Kbd> move
              </HStack>
              <HStack gap="1">
                <Kbd>↵</Kbd> open
              </HStack>
              <HStack gap="1">
                <Kbd>Esc</Kbd> close
              </HStack>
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
