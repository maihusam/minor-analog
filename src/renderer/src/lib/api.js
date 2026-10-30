// Thin wrapper over window.api (see src/preload/index.js). Every call returns
// the data directly and throws an Error with a readable message on failure.
const raw = () => window.api

async function unwrap(promise) {
  const res = await promise
  if (!res.ok) throw new Error(res.error)
  return res.data
}

export const api = new Proxy(
  {},
  {
    get(_, name) {
      const fn = raw()[name]
      if (typeof fn !== 'function') return undefined
      // Event subscriptions return an unsubscribe function, not a promise.
      if (/^on[A-Z]/.test(name)) return fn
      if (name === 'pathForFile') return fn
      return (...args) => unwrap(fn(...args))
    }
  }
)
