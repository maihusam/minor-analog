// Turns a place written in a log ("Pune, IN") into [latitude, longitude], offline.
// Cities above 100,000 people and all capitals, from GeoNames (CC BY 4.0).
import cities from './data/cities.js'

const clean = (s) =>
  s
    .normalize('NFD')
    .replace(/-/g, ' ')
    .replace(/[^a-zA-Z ]/g, '')
    .trim()
    .toLowerCase()

const ALIAS = {
  bangalore: 'bengaluru',
  bombay: 'mumbai',
  calcutta: 'kolkata',
  madras: 'chennai',
  gurgaon: 'gurugram',
  kiev: 'kyiv',
  saigon: 'ho chi minh city'
}

const names = new Intl.DisplayNames(['en'], { type: 'region' })
const codes = new Map(
  Object.keys(cities).flatMap((code) => [
    [code.toLowerCase(), code],
    [clean(names.of(code)), code]
  ])
)
codes.set('uk', 'GB').set('usa', 'US')

// "Frankfurt" should find "Frankfurt am Main"; the lists are ordered by size
const inCountry = (code, city) =>
  cities[code].find((c) => c[0] === city) ?? cities[code].find((c) => c[0].startsWith(`${city} `))

/** Null when the place is not known: the globe shows nothing rather than a guess. */
export function locate(text) {
  const parts = String(text ?? '')
    .split(',')
    .map(clean)
    .filter(Boolean)
  if (!parts.length) return null
  const country = codes.get(parts.at(-1))
  const city = ALIAS[parts[0]] ?? parts[0]
  if (country && parts.length > 1) return inCountry(country, city)?.slice(1) ?? null
  if (country) {
    // a whole country: the middle of its ten largest cities
    const top = cities[country].slice(0, 10)
    return [1, 2].map((i) => top.reduce((sum, c) => sum + c[i], 0) / top.length)
  }
  for (const code in cities) {
    const exact = cities[code].find((c) => c[0] === city)
    if (exact) return exact.slice(1)
  }
  return null
}
