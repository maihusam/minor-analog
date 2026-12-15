// A file that could not be imported, reported over whatever screen is open.
import { FileX2 } from 'lucide-react'
import { motion } from 'motion/react'
import { useApp } from '../state/AppState.jsx'
import { Button, Dialog } from './ui.jsx'

export function ImportError() {
  const { run, resetRun, startImport } = useApp()

  return (
    <Dialog
      open={run.phase === 'error'}
      onClose={resetRun}
      size="sm"
      title="File not imported"
      footer={
        <>
          <Button onClick={resetRun}>Close</Button>
          <Button
            variant="primary"
            onClick={() => {
              resetRun()
              startImport('dialog')
            }}
          >
            Choose another file
          </Button>
        </>
      }
    >
      <div className="import-error">
        <motion.span
          className="import-error-icon"
          initial={{ scale: 0.5, rotate: -12 }}
          animate={{ scale: 1, rotate: 0 }}
          transition={{ type: 'spring', stiffness: 260, damping: 16 }}
        >
          <FileX2 size={26} />
        </motion.span>
        <p className="strong">{run.error}</p>
        <p className="small muted">Nothing was saved. Fix the file and try again.</p>
      </div>
    </Dialog>
  )
}
