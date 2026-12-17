import { ThemeProvider } from 'next-themes'
import '@fontsource-variable/archivo/wdth.css'
import './tailwind.css'

export function Provider({ children }) {
  return (
    <ThemeProvider
      attribute="class"
      defaultTheme="light"
      disableTransitionOnChange
      storageKey="analog-theme"
    >
      {children}
    </ThemeProvider>
  )
}
