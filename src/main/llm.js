import { LLM_TIMEOUT_MS, OLLAMA_URL } from './config.js'
import { RULE_BY_ID } from '../shared/ruleMeta.js'

const SYSTEM =
  'You are a security analyst assistant. Reply with two or three plain sentences that explain what the facts mean for this case, using the background. ' +
  'Never contradict the facts. Do not invent names, numbers or causes. Do not repeat the labels Facts or Background. No lists, headings or markdown.'

const EXAMPLE_FACTS =
  '6 failed logins for svc_backup between 02:10:11 and 02:12:40 UTC, from 198.51.100.9.'
const EXAMPLE_TEXT =
  'Six failed logins within three minutes against one account from a single address looks like automated password guessing. ' +
  'If nothing locks the account, the attacker can keep trying until a guess works.'

/** The user turn for one alert: the rule, what the code found, and what that kind of finding usually means. */
function userTurn(ruleId, summary) {
  const rule = RULE_BY_ID[ruleId]
  return `Rule: ${rule?.name ?? ruleId}\nFacts: ${summary}\nBackground: ${rule?.why ?? ''}\n\nExplain in two sentences what this means for this case.`
}

/**
 * One worked example, then the real case, as chat turns. Small models follow
 * this far better than a bare completion-style prompt, which they tend to echo.
 */
export function buildMessages(alert) {
  return [
    { role: 'system', content: SYSTEM },
    { role: 'user', content: userTurn('R1', EXAMPLE_FACTS) },
    { role: 'assistant', content: EXAMPLE_TEXT },
    { role: 'user', content: userTurn(alert.ruleId, alert.summary) }
  ]
}

/** What is stored for audit: the part of the conversation that is specific to this alert. */
export function buildPrompt(alert) {
  return userTurn(alert.ruleId, alert.summary)
}

/** The explanation shown when the model is unavailable or its output is unusable. */
export function templateText(alert) {
  return (
    RULE_BY_ID[alert.ruleId]?.why ??
    'This activity matched a detection rule and should be reviewed.'
  )
}

/**
 * Small models ramble, repeat the prompt, or add markdown. Keep the first few
 * complete sentences, or return null when nothing usable is left.
 */
export function cleanLlmText(raw) {
  if (typeof raw !== 'string') return null
  let text = raw
    .replace(/<think>[\s\S]*?<\/think>/gi, ' ')
    .replace(/^\s*(explanation|answer)\s*:\s*/i, '')
    .replace(/[*_`#>]+/g, '')
    .replace(/^\s*[-•]\s+/gm, '')
    .replace(/\s+/g, ' ')
    .trim()
  if (!text) return null
  // the model repeated the prompt instead of answering
  if (/\b(facts|background)\s*:/i.test(text)) return null

  const sentences = text.split(/(?<=[.!?])\s+/)
  // A reply cut off mid-sentence: drop the stub if we have something complete.
  if (sentences.length > 1 && !/[.!?]["')\]]?$/.test(sentences[sentences.length - 1]))
    sentences.pop()

  const kept = []
  let length = 0
  for (const s of sentences) {
    if (kept.length >= 3 || length + s.length > 520) break
    kept.push(s)
    length += s.length + 1
  }
  text = kept.join(' ').trim()
  if (text.length < 40) return null
  return text
}

export async function getOllamaStatus(settings, url = OLLAMA_URL) {
  const base = { running: false, models: [], model: settings.model, modelInstalled: false }
  try {
    const res = await fetch(`${url}/api/tags`, { signal: AbortSignal.timeout(1500) })
    if (!res.ok) return base
    const body = await res.json()
    const models = (body.models || []).map((m) => ({
      name: m.name,
      sizeMb: Math.round((m.size || 0) / 1e6),
      params: m.details?.parameter_size || null
    }))
    const modelInstalled = models.some(
      (m) => m.name === settings.model || m.name === `${settings.model}:latest`
    )
    return { running: true, models, model: settings.model, modelInstalled }
  } catch {
    return base
  }
}

/** Calls Ollama once. Throws on network errors, timeouts and unusable output. */
export async function generateExplanation(
  alert,
  settings,
  { url = OLLAMA_URL, timeoutMs = LLM_TIMEOUT_MS } = {}
) {
  const prompt = buildPrompt(alert)
  const started = Date.now()
  const res = await fetch(`${url}/api/chat`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      model: settings.model,
      messages: buildMessages(alert),
      stream: false,
      options: { temperature: 0.2, num_predict: 160 }
    }),
    signal: AbortSignal.timeout(timeoutMs)
  })
  if (!res.ok) throw new Error(`Ollama answered with status ${res.status}`)
  const body = await res.json()
  const text = cleanLlmText(body.message?.content)
  if (!text) {
    const err = new Error('The model returned no usable text')
    err.unusable = true // the model is reachable; this one answer was just bad
    throw err
  }
  return { source: 'llm', model: settings.model, prompt, text, durationMs: Date.now() - started }
}

export function templateExplanation(alert) {
  return {
    source: 'template',
    model: null,
    prompt: null,
    text: templateText(alert),
    durationMs: null
  }
}

/**
 * Explains alerts one at a time. Falls back to the template per alert, and
 * stops calling the model after two network failures or timeouts in a row so a
 * dead model does not cost 60 s per alert. A merely poor answer does not count.
 */
export async function explainAlerts(
  db,
  alertIds,
  { emit = () => {}, url, timeoutMs, shouldStop = () => false, importId } = {}
) {
  const settings = db.getSettings()
  const status = await getOllamaStatus(settings, url)
  let usable = status.running && status.modelInstalled
  let failures = 0
  let llmCount = 0

  for (let i = 0; i < alertIds.length; i++) {
    if (shouldStop()) break
    const found = db.getAlert(alertIds[i])
    if (!found) continue
    let result = null
    if (usable) {
      try {
        result = await generateExplanation(found.alert, settings, { url, timeoutMs })
        failures = 0
        llmCount++
      } catch (err) {
        if (err.unusable) failures = 0
        else if (++failures >= 2) usable = false
      }
    }
    db.saveExplanation({ alertId: found.alert.id, ...(result || templateExplanation(found.alert)) })
    emit({ importId, done: i + 1, total: alertIds.length, alertId: found.alert.id })
  }
  return { llmCount, total: alertIds.length, modelUsed: status.running && status.modelInstalled }
}
