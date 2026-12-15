import { useTheme } from 'next-themes'

// Components that draw on a canvas need literal colours, not CSS variables.
export function useColors() {
  const { resolvedTheme } = useTheme()
  const dark = resolvedTheme === 'dark'
  return {
    theme: dark ? 'dark' : 'light',
    fg: dark ? '#fafafa' : '#18181b',
    accent: dark ? '#60a5fa' : '#2563eb',
    solid: dark ? '#3b82f6' : '#2563eb',
    dot: dark ? '#2e2e36' : '#d9dbe3'
  }
}
