// The alert whose card is under the pointer; the stage turns the Earth to it.
let id = null
let quietUntil = 0
const listeners = new Set()

export const hovered = {
  get: () => id,
  /** Letting go of the Earth over a card must not turn it away again. */
  pause() {
    quietUntil = performance.now() + 400
  },
  set(next) {
    if (next !== null && performance.now() < quietUntil) return
    if (next === id) return
    id = next
    for (const fn of listeners) fn()
  },
  subscribe(fn) {
    listeners.add(fn)
    return () => listeners.delete(fn)
  }
}
