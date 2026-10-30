import { useEffect, useRef, useState } from 'react'
import { Box, chakra, Flex, Text } from '@chakra-ui/react'
import { Check, CircleAlert, Info, X } from 'lucide-react'
import { api } from '../lib/api.js'
import { useApp } from '../state/AppState.jsx'
import { Eyebrow } from './ui.jsx'

const TONE = {
  info: { color: 'fg.muted', Icon: Info },
  ok: { color: 'sev.medium', Icon: Check },
  error: { color: 'sev.critical', Icon: CircleAlert }
}

export function Toasts() {
  const { toasts, dismissToast } = useApp()
  return (
    <Flex
      position="fixed"
      right="18px"
      bottom="18px"
      direction="column"
      gap="8px"
      zIndex={2000}
      aria-live="polite"
      maxW="420px"
    >
      {toasts.map((t) => {
        const { color, Icon } = TONE[t.tone] || TONE.info
        return (
          <Flex
            key={t.id}
            role="status"
            gap="12px"
            align="flex-start"
            p="12px 14px"
            bg="lg.raised"
            borderWidth="1px"
            borderColor="lg.lineStrong"
            borderLeftWidth="3px"
            borderLeftColor={color}
            rounded="md"
            boxShadow="0 10px 30px rgba(0,0,0,.35)"
            style={{ animation: 'lg-slide-in .22s cubic-bezier(.2,.7,.2,1) both' }}
          >
            <Box color={color} mt="2px">
              <Icon size={16} />
            </Box>
            <Box flex="1" minW="0">
              <Text fontSize="13px" fontWeight="600">
                {t.title}
              </Text>
              {t.body && (
                <Text fontSize="12.5px" color="fg.muted" mt="2px" wordBreak="break-word">
                  {t.body}
                </Text>
              )}
              {t.action && (
                <chakra.button
                  mt="6px"
                  fontSize="12.5px"
                  fontWeight="600"
                  color="accent.solid"
                  textDecoration="underline"
                  textUnderlineOffset="3px"
                  onClick={() => {
                    t.action.onClick()
                    dismissToast(t.id)
                  }}
                >
                  {t.action.label}
                </chakra.button>
              )}
            </Box>
            <chakra.button
              aria-label="Dismiss"
              color="fg.subtle"
              _hover={{ color: 'fg' }}
              onClick={() => dismissToast(t.id)}
            >
              <X size={14} />
            </chakra.button>
          </Flex>
        )
      })}
    </Flex>
  )
}

/** Full-window drop target: a CSV dropped anywhere starts an import. */
export function DropOverlay({ onImported }) {
  const { startImport, toast, run } = useApp()
  const [over, setOver] = useState(false)
  const depth = useRef(0)

  useEffect(() => {
    const hasFiles = (e) =>
      e.dataTransfer && Array.from(e.dataTransfer.types || []).includes('Files')
    const enter = (e) => {
      if (!hasFiles(e)) return
      e.preventDefault()
      depth.current++
      setOver(true)
    }
    const overFn = (e) => hasFiles(e) && e.preventDefault()
    const leave = (e) => {
      if (!hasFiles(e)) return
      depth.current = Math.max(0, depth.current - 1)
      if (depth.current === 0) setOver(false)
    }
    const drop = (e) => {
      if (!hasFiles(e)) return
      e.preventDefault()
      depth.current = 0
      setOver(false)
      const file = e.dataTransfer.files[0]
      const path = file && api.pathForFile(file)
      if (!path) {
        toast({
          title: 'Could not read that file',
          body: 'Try the Choose file button instead.',
          tone: 'error'
        })
        return
      }
      if (run.phase === 'running') {
        toast({ title: 'An import is already running', tone: 'info' })
        return
      }
      onImported?.()
      startImport('path', path)
    }
    window.addEventListener('dragenter', enter)
    window.addEventListener('dragover', overFn)
    window.addEventListener('dragleave', leave)
    window.addEventListener('drop', drop)
    return () => {
      window.removeEventListener('dragenter', enter)
      window.removeEventListener('dragover', overFn)
      window.removeEventListener('dragleave', leave)
      window.removeEventListener('drop', drop)
    }
  }, [startImport, toast, onImported, run.phase])

  if (!over) return null
  return (
    <Flex
      position="fixed"
      inset="0"
      zIndex={1900}
      align="center"
      justify="center"
      bg="lg.canvas"
      opacity={0.96}
      pointerEvents="none"
      p="28px"
    >
      <Flex
        w="100%"
        h="100%"
        align="center"
        justify="center"
        direction="column"
        gap="10px"
        borderWidth="2px"
        borderStyle="dashed"
        borderColor="accent.solid"
        rounded="xl"
        bg="accent.soft"
      >
        <Eyebrow color="accent.solid">CSV log file</Eyebrow>
        <Text fontFamily="heading" fontSize="52px" letterSpacing="-0.02em">
          Drop to analyse
        </Text>
        <Text color="fg.muted">Everything is processed on this computer.</Text>
      </Flex>
    </Flex>
  )
}
