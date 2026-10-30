// Usage: node scripts/generate-logs.mjs [--rows 20000] [--seed 7] [--out sample-data/logs.csv] [--fixtures]
import { mkdirSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { generateDataset, makeFixtures, toCsv } from './lib/dataset.mjs'

const args = process.argv.slice(2)
const opt = (name, fallback) => {
  const i = args.indexOf(`--${name}`)
  return i >= 0 && args[i + 1] ? args[i + 1] : fallback
}

const rows = Number(opt('rows', 20000))
const seed = Number(opt('seed', 7))
const out = opt('out', 'sample-data/logs.csv')

const data = generateDataset({ rows, seed })
mkdirSync(dirname(out), { recursive: true })
writeFileSync(out, toCsv(data.rows), 'utf8')
writeFileSync(out.replace(/\.csv$/, '.truth.json'), JSON.stringify(data.truth, null, 2), 'utf8')
console.log(`Wrote ${data.rows.length} rows over ${data.days} days to ${out}`)

if (args.includes('--fixtures')) {
  const dir = join(dirname(out), 'fixtures')
  mkdirSync(dir, { recursive: true })
  for (const [name, content] of Object.entries(makeFixtures(data.rows))) {
    writeFileSync(join(dir, name), content, 'utf8')
  }
  console.log(`Wrote broken-file fixtures to ${dir}`)
}
