import { createSystem, defaultConfig, defineConfig } from '@chakra-ui/react'

// "Paper" in light mode, "ink" in dark mode. One restrained signal colour
// (vermilion) is reserved for things that need action. Severity gets its own
// four hues, always paired with a shape so colour is never the only cue.
const pair = (light, dark) => ({ value: { base: light, _dark: dark } })

const config = defineConfig({
  globalCss: {
    'html, body, #root': { height: '100%' },
    body: {
      bg: 'lg.canvas',
      color: 'fg',
      fontFamily: 'body',
      fontSize: '14px',
      lineHeight: '1.5',
      overflow: 'hidden',
      WebkitFontSmoothing: 'antialiased',
      fontFeatureSettings: '"tnum" 1, "ss01" 1'
    },
    '::selection': { bg: 'accent.solid', color: 'accent.contrast' },
    'button, [role="button"], a': { cursor: 'pointer' },
    ':focus-visible': { outline: '2px solid', outlineColor: 'accent.solid', outlineOffset: '2px' }
  },
  theme: {
    tokens: {
      fonts: {
        heading: { value: "'Newsreader Variable', 'Iowan Old Style', Georgia, serif" },
        body: { value: "'Instrument Sans Variable', 'Segoe UI', system-ui, sans-serif" },
        mono: { value: "'JetBrains Mono Variable', Consolas, 'Courier New', monospace" }
      },
      radii: {
        xs: { value: '2px' },
        sm: { value: '3px' },
        md: { value: '4px' },
        lg: { value: '6px' },
        xl: { value: '8px' },
        '2xl': { value: '10px' }
      }
    },
    semanticTokens: {
      colors: {
        // surfaces
        'lg.canvas': pair('#f1ede2', '#0e0e0d'),
        'lg.panel': pair('#f9f6ee', '#151514'),
        'lg.raised': pair('#fffdf8', '#1c1c1a'),
        'lg.sunken': pair('#e8e3d4', '#1b1b19'),
        'lg.line': pair('#d9d2bf', '#272622'),
        'lg.lineStrong': pair('#b7ae97', '#3d3c35'),
        'lg.bar': pair('#bdb49d', '#3a3932'),
        'lg.barHot': pair('#1a1814', '#eae6da'),
        // signal
        'accent.solid': pair('#d4361c', '#ff5b3a'),
        'accent.contrast': pair('#fff8f0', '#1a0904'),
        'accent.soft': pair('rgba(212,54,28,0.10)', 'rgba(255,91,58,0.14)'),
        // severity
        'sev.critical': pair('#c42b17', '#ff5a47'),
        'sev.high': pair('#b86a00', '#f4a52a'),
        'sev.medium': pair('#1f7a72', '#46c2b2'),
        'sev.low': pair('#55639a', '#8fa2d8'),
        'sevbg.critical': pair('rgba(196,43,23,0.10)', 'rgba(255,90,71,0.14)'),
        'sevbg.high': pair('rgba(184,106,0,0.11)', 'rgba(244,165,42,0.14)'),
        'sevbg.medium': pair('rgba(31,122,114,0.11)', 'rgba(70,194,178,0.13)'),
        'sevbg.low': pair('rgba(85,99,154,0.11)', 'rgba(143,162,216,0.13)'),
        // built-in tokens, remapped so Chakra's own parts (dialogs, popovers) match
        bg: {
          DEFAULT: pair('#f1ede2', '#0e0e0d'),
          subtle: pair('#f9f6ee', '#151514'),
          muted: pair('#e8e3d4', '#1b1b19'),
          panel: pair('#f9f6ee', '#151514'),
          emphasized: pair('#d9d2bf', '#272622'),
          inverted: pair('#1a1814', '#eae6da')
        },
        fg: {
          DEFAULT: pair('#1a1814', '#eae6da'),
          muted: pair('#5c5649', '#a19c8d'),
          subtle: pair('#8a846f', '#6b675b'),
          inverted: pair('#f1ede2', '#0e0e0d')
        },
        border: {
          DEFAULT: pair('#d9d2bf', '#272622'),
          muted: pair('#e3dcc9', '#1f1e1b'),
          subtle: pair('#e8e3d4', '#1a1a18'),
          emphasized: pair('#b7ae97', '#3d3c35')
        }
      }
    }
  }
})

export const system = createSystem(defaultConfig, config)
