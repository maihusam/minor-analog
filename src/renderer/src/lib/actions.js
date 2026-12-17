import { api } from './api.js'

/** Asks for a save location, writes the report, and offers to reveal it. */
export async function exportReport(importId, toast) {
  if (!importId) {
    toast({ title: 'Nothing to export', body: 'Import a log file first.', tone: 'info' })
    return
  }
  try {
    const res = await api.exportReport(importId)
    if (!res) return
    toast({
      title: 'Report saved',
      body: res.path.length > 50 ? `…${res.path.slice(-49)}` : res.path, // the name is at the end
      tone: 'ok',
      action: { label: 'Show in folder', onClick: () => api.reveal(res.path) }
    })
  } catch (err) {
    toast({ title: 'Could not save the report', body: err.message, tone: 'error' })
  }
}
