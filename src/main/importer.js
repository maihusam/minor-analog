import { readFile } from 'node:fs/promises'
import { extname, basename } from 'node:path'
import { parseCsv } from './parser.js'
import { analyze } from './analyzer.js'
import { foundSummary, sampleLines } from './preview.js'

/** An error whose message is safe and useful to show to the analyst. */
export class UserError extends Error {}

const tick = () => new Promise((resolve) => setImmediate(resolve))

/**
 * Reads, parses, analyses and saves one CSV. `emit` receives stage names so the
 * UI can show progress; we yield between stages so those messages get out. It may return a promise to pace them.
 */
export async function runImport({ db, filePath, text, filename }, emit = () => {}) {
  const name = filename || (filePath ? basename(filePath) : 'import.csv')
  if (text == null) {
    if (extname(filePath).toLowerCase() !== '.csv')
      throw new UserError('Only .csv files are supported.')
    await emit({ stage: 'reading', filename: name })
    try {
      text = await readFile(filePath, 'utf8')
    } catch {
      throw new UserError('Could not read that file.')
    }
  }

  await tick()
  await emit({ stage: 'parsing', sample: sampleLines(text) })
  const t0 = Date.now()
  const parsed = parseCsv(text)
  if (!parsed.ok) throw new UserError(parsed.error)
  const parseMs = Date.now() - t0

  const base = db.maxEventId()
  parsed.events.forEach((e, i) => (e.id = base + i + 1))

  await tick()
  await emit({
    stage: 'detecting',
    rowCount: parsed.rowCount,
    rejectedCount: parsed.rejectedCount
  })
  const t1 = Date.now()
  const analysis = analyze(parsed.events, parsed.nonEmpty)
  const detectMs = Date.now() - t1
  await emit({ found: foundSummary(parsed.events, analysis) }) // still the same stage

  await tick()
  await emit({ stage: 'saving' })
  const t2 = Date.now()
  const { importId, alertIds } = db.saveImport({ filename: name, parsed, analysis })
  const saveMs = Date.now() - t2

  return {
    importId,
    filename: name,
    rowCount: parsed.rowCount,
    rejectedCount: parsed.rejectedCount,
    alertCount: alertIds.length,
    skippedRules: analysis.skipped,
    timings: { parseMs, detectMs, saveMs }
  }
}
