import { ChakraProvider } from '@chakra-ui/react'
import { ThemeProvider } from 'next-themes'
import { system } from './system.js'

export function Provider({ children }) {
  return (
    <ChakraProvider value={system}>
      <ThemeProvider
        attribute="class"
        defaultTheme="dark"
        disableTransitionOnChange
        storageKey="logguard-theme"
      >
        {children}
      </ThemeProvider>
    </ChakraProvider>
  )
}
