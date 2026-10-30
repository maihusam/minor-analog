import { useEffect, useRef, useState } from 'react'
import { Center, Heading, Stack, Text } from '@chakra-ui/react'
import { FileUp } from 'lucide-react'
import { api } from '../lib/api.js'
import { useApp } from '../state/AppState.jsx'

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
    <Center position="fixed" inset="0" zIndex="overlay" bg="bg/90" p="6" pointerEvents="none">
      <Center
        w="full"
        h="full"
        borderWidth="2px"
        borderStyle="dashed"
        borderColor="blue.solid"
        rounded="lg"
        bg="blue.subtle"
      >
        <Stack align="center" gap="2">
          <FileUp size={40} />
          <Heading size="2xl">Drop to analyse</Heading>
          <Text color="fg.muted">Everything is processed on this computer.</Text>
        </Stack>
      </Center>
    </Center>
  )
}
