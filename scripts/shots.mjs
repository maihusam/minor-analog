// Usage: npm run shots   -> writes PNGs of every screen (both themes) to ./.shots
// Uses a throwaway data folder so your real cases are untouched.
import { spawnSync } from 'node:child_process'
import { mkdtempSync } from 'node:fs'
import { createRequire } from 'node:module'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'

const electron = createRequire(import.meta.url)('electron')
const result = spawnSync(electron, ['.'], {
  stdio: 'inherit',
  env: {
    ...process.env,
    LOGGUARD_SHOTS: resolve('.shots'),
    LOGGUARD_USERDATA: mkdtempSync(join(tmpdir(), 'logguard-shots-'))
  }
})
process.exit(result.status ?? 1)
