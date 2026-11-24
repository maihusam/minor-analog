// Development helper: ANALOG_SHOTS=<dir> launches the app, imports the sample
// file, writes PNG screenshots of each screen in the light theme, then quits.
// A small stand-in for Ollama is started so the AI-generated state can be seen.
import { app } from 'electron'
import { mkdirSync, writeFileSync } from 'node:fs'
import http from 'node:http'
import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { runImport } from './importer.js'
import { explainAlerts } from './llm.js'

const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

const REPLIES = {
  R1: 'Seven failed logins in under three minutes against a service account from one outside address looks like automated password guessing. If the account has no lockout, the attacker can keep trying until a guess works.',
  R2: 'A successful login right after six failures suggests the guessing may have worked. Because it came from an address the account has never used, the account should be treated as possibly compromised until the owner confirms.',
  R3: 'One address touching FTP, SSH, SMTP and RDP within a minute is how an attacker maps which services a machine exposes. It usually comes before an attempt to log in or exploit one of them.',
  R4: 'More than four hundred events in a single minute is far above the normal rate. A flood like this can be a scripted attack or a failing service, and it can hide quieter activity happening at the same time.'
}

function mockOllama() {
  return http
    .createServer((req, res) => {
      res.setHeader('Content-Type', 'application/json')
      if (req.url === '/api/tags') {
        res.end(
          JSON.stringify({
            models: [
              { name: 'qwen2.5:0.5b', size: 397e6, details: { parameter_size: '494M' } },
              { name: 'gemma3:1b', size: 815e6, details: { parameter_size: '1B' } }
            ]
          })
        )
      } else {
        let body = ''
        req.on('data', (c) => (body += c))
        req.on('end', () => {
          const prompt = (JSON.parse(body).messages || []).map((m) => m.content).join('\n')
          const names = [...prompt.matchAll(/Rule: ([^\n]+)/g)].map((m) => m[1])
          const key = {
            'Repeated failed logins': 'R1',
            'Login succeeded after failures': 'R2',
            'Port scan': 'R3',
            'Log volume spike': 'R4'
          }[names.at(-1)]
          setTimeout(
            () =>
              res.end(
                JSON.stringify({
                  message: {
                    content:
                      REPLIES[key] ||
                      'This pattern is unusual for the account involved and is worth confirming with its owner before it is dismissed.'
                  }
                })
              ),
            120
          )
        })
      }
    })
    .on('error', () => {
      /* a real Ollama is already listening, so use that instead */
    })
    .listen(11434, '127.0.0.1')
}

export async function runShots(win, db) {
  const out = process.env.ANALOG_SHOTS
  mkdirSync(out, { recursive: true })
  const server = mockOllama()

  const samples = [
    join(process.resourcesPath || '', 'sample-data', 'logs.csv'),
    join(app.getAppPath(), 'sample-data', 'logs.csv')
  ]
  const res = await runImport({ db, filePath: samples.find((p) => existsSync(p)) })
  await explainAlerts(db, db.pendingExplainIds(res.importId), { importId: res.importId })

  const { rows } = db.listAlerts({ importId: res.importId })
  const byRule = (id) => rows.find((r) => r.ruleId === id)
  db.updateAlert(byRule('R1').id, { status: 'investigating' })
  db.updateAlert(byRule('R4').id, { status: 'resolved' })
  db.updateAlert(byRule('R2').id, {
    note: 'Called the owner at 09:10, no answer yet. Password reset requested.'
  })

  const run = (js) => win.webContents.executeJavaScript(js)
  const shot = async (name, hash, wait = 1100, after) => {
    await run(`location.hash = ${JSON.stringify(hash)}`)
    await sleep(wait)
    if (after) {
      await run(after)
      await sleep(500)
    }
    const img = await win.webContents.capturePage()
    writeFileSync(join(out, `${name}.png`), img.toPNG())
  }

  win.webContents.reload()
  await sleep(1800)
  const names = await run(
    '(function(){var n=document.styleSheets.length,c=0,hit="";for(var i=0;i<n;i++){try{var rs=document.styleSheets[i].cssRules;c+=rs.length;for(var j=0;j<rs.length;j++){var t=rs[j].cssText;var k=t.indexOf("sev");if(k>-1&&!hit)hit=t.slice(Math.max(0,k-120),k+200)}}catch(e){hit+="ERR "+e.message}}var cs=getComputedStyle(document.documentElement);return "sheets="+n+" rules="+c+" computed="+cs.getPropertyValue("--chakra-colors-sev-critical")+"|"+cs.getPropertyValue("--chakra-colors-lg-canvas")+"|"+cs.getPropertyValue("--chakra-fonts-heading")+" HIT="+hit})()'
  )
  writeFileSync(join(out, 'vars.txt'), names)

  for (const theme of ['light']) {
    await run(
      `localStorage.setItem('analog-theme', '${theme}'); localStorage.setItem('lg-active', '${res.importId}')`
    )
    win.webContents.reload()
    await sleep(1800)
    await shot(`${theme}-1-overview`, '#/')
    await shot(
      `${theme}-2-timeline`,
      '#/timeline',
      1000,
      `document.querySelector('svg [role=button]')?.dispatchEvent(new MouseEvent('click', {bubbles:true}))`
    )
    await shot(`${theme}-3-alerts`, `#/alerts/${byRule('R2').id}`)
    for (const rule of ['R3', 'R7', 'R4', 'R8']) {
      await shot(`${theme}-3-alerts-${rule}`, `#/alerts/${byRule(rule).id}`, 900)
    }
    await shot(`${theme}-4-import`, '#/import')
    await shot(
      `${theme}-5-palette`,
      '#/',
      600,
      `window.dispatchEvent(new KeyboardEvent('keydown', { key: 'k', ctrlKey: true, bubbles: true }))`
    )
    await run(
      `document.activeElement && document.activeElement.blur(); document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))`
    )
    await sleep(500)
    await shot(
      `${theme}-6-ollama`,
      '#/',
      400,
      `Array.from(document.querySelectorAll('button')).find((b) => b.textContent.includes('Ollama'))?.click()`
    )
    await run(
      `document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))`
    )
    await sleep(400)
    await shot(
      `${theme}-7-import-done`,
      '#/import',
      600,
      `Array.from(document.querySelectorAll('button')).find((b) => b.textContent.includes('Use the sample dataset'))?.click()`
    )
    await sleep(2500)
    const img = await win.webContents.capturePage()
    writeFileSync(join(out, `${theme}-7-import-done.png`), img.toPNG())
  }

  server.close()
  app.exit(0)
}
