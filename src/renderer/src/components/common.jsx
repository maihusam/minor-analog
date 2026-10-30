import { Badge, Box, Heading, HStack, Stack, Text } from '@chakra-ui/react'
import { SEV, STATUS_LABEL, STATUS_PALETTE } from '../lib/format.js'

export function SeverityBadge({ severity, ...rest }) {
  return (
    <Badge colorPalette={SEV[severity].palette} variant="subtle" {...rest}>
      {SEV[severity].label}
    </Badge>
  )
}

export function StatusBadge({ status, ...rest }) {
  return (
    <Badge colorPalette={STATUS_PALETTE[status]} variant="surface" {...rest}>
      {STATUS_LABEL[status]}
    </Badge>
  )
}

export function PageHeader({ title, description, children }) {
  return (
    <HStack justify="space-between" align="flex-start" gap="4" wrap="wrap">
      <Stack gap="1">
        <Heading size="2xl">{title}</Heading>
        {description && <Text color="fg.muted">{description}</Text>}
      </Stack>
      {children && <Box>{children}</Box>}
    </HStack>
  )
}
