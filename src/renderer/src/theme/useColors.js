import { useTheme } from 'next-themes'

// Components that draw on a canvas need literal colours, not CSS variables.
export function useColors() {
  const { resolvedTheme } = useTheme()
  const dark = resolvedTheme === 'dark'
  return {
    theme: dark ? 'dark' : 'light',
    fg: dark ? '#fafafa' : '#18181b',
    shine: '#8b9297'
  }
}
