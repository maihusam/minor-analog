// A file that could not be imported, reported over whatever screen is open.
import { useApp } from '../state/AppState.jsx'
import { Button, Dialog } from './ui.jsx'

export function ImportError() {
  const { run, resetRun, startImport } = useApp()

  return (
    <Dialog
      open={run.phase === 'error'}
      onClose={resetRun}
      size="sm"
      roomy
      title={
        <>
          <span className="import-error-file">{run.filename ?? 'The file'} was not added</span>
          {run.error}
        </>
      }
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
      <p className="muted">Nothing was saved. Fix the file and try again.</p>
    </Dialog>
  )
}
