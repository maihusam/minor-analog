import { forwardRef } from 'react'
import { Box, chakra, Flex, Text } from '@chakra-ui/react'
import { cv, sevColor, SEV } from '../lib/format.js'

// ---- buttons ---------------------------------------------------------------

const BTN = {
  primary: {
    bg: 'fg',
    color: 'fg.inverted',
    borderColor: 'fg',
    _hover: { opacity: 0.86 }
  },
  signal: {
    bg: 'accent.solid',
    color: 'accent.contrast',
    borderColor: 'accent.solid',
    _hover: { opacity: 0.88 }
  },
  quiet: {
    bg: 'transparent',
    color: 'fg',
    borderColor: 'lg.lineStrong',
    _hover: { bg: 'lg.sunken' }
  },
  ghost: {
    bg: 'transparent',
    color: 'fg.muted',
    borderColor: 'transparent',
    _hover: { bg: 'lg.sunken', color: 'fg' }
  },
  danger: {
    bg: 'transparent',
    color: 'sev.critical',
    borderColor: 'sev.critical',
    _hover: { bg: 'sevbg.critical' }
  }
}

export const Btn = forwardRef(function Btn(
  { variant = 'quiet', size = 'md', icon, children, ...rest },
  ref
) {
  const small = size === 'sm'
  return (
    <chakra.button
      ref={ref}
      type="button"
      display="inline-flex"
      alignItems="center"
      justifyContent="center"
      gap="2"
      h={small ? '28px' : '34px'}
      px={small ? '10px' : '14px'}
      fontSize={small ? '12px' : '13px'}
      fontWeight="550"
      whiteSpace="nowrap"
      rounded="sm"
      borderWidth="1px"
      transition="background .12s, border-color .12s, color .12s, opacity .12s, transform .08s"
      _active={{ transform: 'translateY(1px)' }}
      _disabled={{ opacity: 0.4, cursor: 'not-allowed', pointerEvents: 'none' }}
      {...BTN[variant]}
      {...rest}
    >
      {icon}
      {children}
    </chakra.button>
  )
})

export const IconBtn = forwardRef(function IconBtn({ label, children, size = 30, ...rest }, ref) {
  return (
    <chakra.button
      ref={ref}
      type="button"
      aria-label={label}
      display="inline-flex"
      alignItems="center"
      justifyContent="center"
      w={`${size}px`}
      h={`${size}px`}
      rounded="sm"
      color="fg.muted"
      transition="background .12s, color .12s"
      _hover={{ bg: 'lg.sunken', color: 'fg' }}
      {...rest}
    >
      {children}
    </chakra.button>
  )
})

// ---- small text pieces -----------------------------------------------------

export function Eyebrow({ children, color = 'fg.subtle', ...rest }) {
  return (
    <Text
      fontFamily="mono"
      fontSize="11px"
      fontWeight="500"
      letterSpacing="0.1em"
      textTransform="uppercase"
      color={color}
      lineHeight="1.3"
      {...rest}
    >
      {children}
    </Text>
  )
}

export function Kbd({ children }) {
  return (
    <chakra.kbd
      display="inline-flex"
      alignItems="center"
      justifyContent="center"
      minW="18px"
      h="18px"
      px="5px"
      fontFamily="mono"
      fontSize="10.5px"
      color="fg.muted"
      bg="lg.panel"
      borderWidth="1px"
      borderBottomWidth="2px"
      borderColor="lg.lineStrong"
      rounded="xs"
    >
      {children}
    </chakra.kbd>
  )
}

export function Mono({ children, ...rest }) {
  return (
    <Text as="span" fontFamily="mono" fontSize="12px" {...rest}>
      {children}
    </Text>
  )
}

// ---- marks -----------------------------------------------------------------

export function SeverityMark({ severity, size = 11 }) {
  const c = sevColor(severity)
  const shape = {
    critical: <path d="M6 0.4 L11.6 6 L6 11.6 L0.4 6 Z" fill={c} />,
    high: <path d="M6 0.8 L11.4 10.8 H0.6 Z" fill={c} />,
    medium: <circle cx="6" cy="6" r="4.8" fill={c} />,
    low: <circle cx="6" cy="6" r="4" fill="none" stroke={c} strokeWidth="1.7" />
  }[severity]
  return (
    <svg width={size} height={size} viewBox="0 0 12 12" aria-hidden="true" style={{ flex: 'none' }}>
      {shape}
    </svg>
  )
}

export function SevTag({ severity, ...rest }) {
  return (
    <Flex as="span" align="center" gap="6px" color={`sev.${severity}`} {...rest}>
      <SeverityMark severity={severity} size={10} />
      <Text
        as="span"
        fontFamily="mono"
        fontSize="10.5px"
        fontWeight="600"
        letterSpacing="0.1em"
        textTransform="uppercase"
      >
        {SEV[severity].label}
      </Text>
    </Flex>
  )
}

export function StatusMark({ status, size = 12 }) {
  const accent = cv('accent.solid')
  const muted = cv('fg.subtle')
  const body = {
    new: <circle cx="6" cy="6" r="3.6" fill={accent} />,
    investigating: (
      <>
        <circle cx="6" cy="6" r="4.6" fill="none" stroke={accent} strokeWidth="1.4" />
        <path d="M6 1.4 A4.6 4.6 0 0 0 6 10.6 Z" fill={accent} />
      </>
    ),
    resolved: (
      <>
        <circle cx="6" cy="6" r="4.8" fill="none" stroke={muted} strokeWidth="1.2" />
        <path
          d="M3.7 6.2 L5.4 7.8 L8.4 4.4"
          fill="none"
          stroke={muted}
          strokeWidth="1.3"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </>
    )
  }[status]
  return (
    <svg width={size} height={size} viewBox="0 0 12 12" aria-hidden="true" style={{ flex: 'none' }}>
      {body}
    </svg>
  )
}

// ---- layout bits -----------------------------------------------------------

export function Figure({ label, value, sub, tone, ...rest }) {
  return (
    <Box {...rest}>
      <Eyebrow>{label}</Eyebrow>
      <Text
        className="num"
        fontFamily="heading"
        fontSize="46px"
        fontWeight="400"
        lineHeight="1.05"
        letterSpacing="-0.02em"
        color={tone || 'fg'}
        mt="6px"
      >
        {value}
      </Text>
      {sub && (
        <Text fontSize="12px" color="fg.muted" mt="2px">
          {sub}
        </Text>
      )}
    </Box>
  )
}

export function SectionTitle({ children, right, sub }) {
  return (
    <Flex
      align="baseline"
      justify="space-between"
      gap="4"
      pb="10px"
      borderBottomWidth="1px"
      borderColor="lg.line"
    >
      <Flex align="baseline" gap="3">
        <Text as="h2" fontFamily="heading" fontSize="21px" fontWeight="500" letterSpacing="-0.01em">
          {children}
        </Text>
        {sub && (
          <Text fontSize="12px" color="fg.subtle">
            {sub}
          </Text>
        )}
      </Flex>
      {right}
    </Flex>
  )
}

export function Spinner({ size = 16 }) {
  return (
    <Box
      w={`${size}px`}
      h={`${size}px`}
      rounded="full"
      borderWidth="2px"
      borderColor="lg.lineStrong"
      borderTopColor="accent.solid"
      style={{ animation: 'lg-spin .7s linear infinite' }}
      flex="none"
    />
  )
}

export function Chip({ active, children, count, ...rest }) {
  return (
    <chakra.button
      type="button"
      display="inline-flex"
      alignItems="center"
      gap="6px"
      h="26px"
      px="10px"
      fontSize="12px"
      fontWeight="500"
      rounded="full"
      borderWidth="1px"
      borderColor={active ? 'fg' : 'lg.line'}
      bg={active ? 'fg' : 'transparent'}
      color={active ? 'fg.inverted' : 'fg.muted'}
      transition="all .12s"
      _hover={active ? {} : { borderColor: 'lg.lineStrong', color: 'fg' }}
      aria-pressed={!!active}
      {...rest}
    >
      {children}
      {count != null && (
        <Text as="span" className="num" fontFamily="mono" fontSize="11px" opacity={0.7}>
          {count}
        </Text>
      )}
    </chakra.button>
  )
}

/** Segmented control. options: [{ value, label, hint }] */
export function Segmented({ value, onChange, options, label }) {
  return (
    <Flex
      role="radiogroup"
      aria-label={label}
      borderWidth="1px"
      borderColor="lg.lineStrong"
      rounded="sm"
      p="2px"
      bg="lg.sunken"
      w="fit-content"
    >
      {options.map((o) => {
        const on = o.value === value
        return (
          <chakra.button
            key={o.value}
            type="button"
            role="radio"
            aria-checked={on}
            onClick={() => onChange(o.value)}
            display="inline-flex"
            alignItems="center"
            gap="7px"
            h="28px"
            px="11px"
            fontSize="12.5px"
            fontWeight="550"
            rounded="xs"
            bg={on ? 'lg.raised' : 'transparent'}
            color={on ? 'fg' : 'fg.muted'}
            boxShadow={on ? `0 1px 0 ${cv('lg.lineStrong')}, 0 1px 3px rgba(0,0,0,.18)` : 'none'}
            transition="all .12s"
            _hover={on ? {} : { color: 'fg' }}
          >
            {o.icon}
            {o.label}
            {o.hint && <Kbd>{o.hint}</Kbd>}
          </chakra.button>
        )
      })}
    </Flex>
  )
}

/** Faint ledger drawing for empty states: rows of log lines, one of them flagged. */
export function LedgerArt({ width = 260 }) {
  const rows = [0.9, 0.62, 0.78, 0.5, 0.84, 0.7, 0.4, 0.74]
  return (
    <svg
      width={width}
      height={width * 0.52}
      viewBox="0 0 260 135"
      role="img"
      aria-label="Illustration of a log file with one flagged line"
    >
      {rows.map((w, i) => {
        const flagged = i === 4
        return (
          <g key={i}>
            <rect
              x="8"
              y={8 + i * 15}
              width="14"
              height="6"
              rx="1"
              fill={cv('lg.lineStrong')}
              opacity="0.5"
            />
            <rect
              x="30"
              y={8 + i * 15}
              width={200 * w}
              height="6"
              rx="1"
              fill={flagged ? cv('accent.solid') : cv('lg.lineStrong')}
              opacity={flagged ? 1 : 0.55}
            />
            {flagged && (
              <rect x="2" y={5 + i * 15} width="3" height="12" rx="1" fill={cv('accent.solid')} />
            )}
          </g>
        )
      })}
    </svg>
  )
}
