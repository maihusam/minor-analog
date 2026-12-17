// The app's shared controls. Each comes from one library: buttons, fields, selects,
// tables, dialogs and badges from Board UI; tabs, checkboxes, switches, popovers and
// tooltips from Animate UI; cards and loaders from React Bits.
import { Focusable, TooltipTrigger, Tabs as AriaTabs } from 'react-aria-components'
import { TabList, Tab } from '@animate-ui/react/primitives/react-aria/tabs'
import { Checkbox } from '@animate-ui/react/primitives/react-aria/checkbox'
import { Switch } from '@animate-ui/react/primitives/react-aria/switch'
import { Tooltip } from '@animate-ui/react/primitives/react-aria/tooltip'
import { Button as BoardButton } from '@/components/base/buttons/button'
import { Chip } from '@/components/base/badges/chip'
import { Modal, ModalBody, ModalFooter, ModalHeader } from '@/components/base/modal/modal'
import { Select, SelectItem } from '@/components/base/select/select'
import {
  Table,
  TableBody,
  TableCell,
  TableColumn,
  TableHeader,
  TableRow
} from '@/components/base/table/table'
import SpotlightCard from '../reactbits/SpotlightCard/SpotlightCard.jsx'
import LatticeLoader from '../reactbits/LatticeLoader/LatticeLoader.jsx'
import { useColors } from '../theme/useColors.js'

const cn = (...classes) => classes.filter(Boolean).join(' ')

export function Card({ title, description, footer, small, children }) {
  const { theme, accent } = useColors()
  return (
    <SpotlightCard
      theme={theme}
      spotlightColor={accent}
      intensity={0.1}
      borderGlow={0.5}
      className={small ? 'card card--small' : 'card'}
      style={{ '--spotlight-card-surface': 'var(--panel)' }}
    >
      {(title || description) && (
        <div className="card-head">
          {title && <h2 className="card-title">{title}</h2>}
          {description && <p className="small muted">{description}</p>}
        </div>
      )}
      {children}
      {footer && <div className="card-foot">{footer}</div>}
    </SpotlightCard>
  )
}

const LINK =
  'h-auto bg-transparent p-0 align-baseline text-accent-500 hover:bg-transparent hover:underline active:bg-transparent'

/** Board UI button, secondary unless told otherwise. `link` reads as inline text. */
export function Button({ variant = 'secondary', size, className, ...rest }) {
  const link = variant === 'link'
  return (
    <BoardButton
      variant={link ? 'ghost' : variant}
      size={link ? 'xs' : size === 'sm' ? 'small' : 'medium'}
      className={cn('[&>span]:gap-1.5', link && LINK, className)}
      {...rest}
    />
  )
}

/** Colour is kept for severity and errors; every other badge is plain. */
export function Badge({ tone = 'gray', children }) {
  const color = {
    critical: 'rose',
    red: 'rose',
    high: 'orange',
    orange: 'orange',
    medium: 'yellow'
  }[tone]
  return (
    <Chip variant="caption" color={color || 'neutral'} className="gap-1">
      {children}
    </Chip>
  )
}

export function Spinner() {
  return (
    <LatticeLoader
      label=""
      showTimer={false}
      cellSize={4}
      gap={1}
      fontSize={1}
      color="var(--accent)"
    />
  )
}

export function Notice({ tone = 'blue', icon: Icon, title, children, action }) {
  return (
    <div className={`notice tone-${tone}`} role={tone === 'red' ? 'alert' : 'status'}>
      {Icon && <Icon size={18} />}
      <div className="grow">
        <p className="strong">{title}</p>
        <div className="small">{children}</div>
      </div>
      {action}
    </div>
  )
}

/**
 * Board UI modal. Escape, outside click and focus trapping come with it.
 * `roomy` is for windows people read: a larger title and more space around it.
 */
export function Dialog({
  open,
  onClose,
  title,
  description,
  footer,
  size = 'md',
  roomy,
  children
}) {
  return (
    <Modal
      isOpen={open}
      onOpenChange={(next) => !next && onClose()}
      size={size}
      className={roomy ? 'dialog-roomy' : undefined}
    >
      <ModalHeader title={title} description={description} />
      <ModalBody>{children}</ModalBody>
      {footer && <ModalFooter>{footer}</ModalFooter>}
    </Modal>
  )
}

/** Board UI select over a plain list of { value, label, tag }. */
export function Pick({ label, value, options, onChange, size = 'md', placeholder }) {
  return (
    <Select
      aria-label={label}
      size={size}
      placeholder={placeholder}
      selectedKey={value || null}
      onSelectionChange={(key) => onChange(String(key))}
      renderValue={({ isPlaceholder, selectedText, defaultChildren }) =>
        isPlaceholder ? defaultChildren : selectedText
      }
    >
      {options.map((o) => (
        <SelectItem key={o.value} id={o.value} textValue={o.label}>
          <span className="grow truncate">{o.label}</span>
          {o.tag && <span className="tiny muted nowrap">{o.tag}</span>}
        </SelectItem>
      ))}
    </Select>
  )
}

/**
 * Board UI table. `columns` are { id, label, right }; `rows` are { id, cells, onAction }.
 * The first column names the row. `headless` keeps the headings for screen readers only.
 */
export function DataTable({ label, columns, rows, headless, scroll }) {
  return (
    <Table
      aria-label={label}
      size="sm"
      containerClassName={scroll ? 'table-scroll' : undefined}
      className={headless ? 'table-headless' : undefined}
    >
      <TableHeader>
        {columns.map((c, i) => (
          <TableColumn key={c.id} isRowHeader={i === 0} className={c.right ? 'right' : undefined}>
            {c.label}
          </TableColumn>
        ))}
      </TableHeader>
      <TableBody>
        {rows.map((row) => (
          <TableRow
            key={row.id}
            id={row.id}
            onAction={row.onAction}
            className={row.onAction ? 'click' : undefined}
          >
            {row.cells.map((cell, i) => (
              <TableCell key={columns[i].id} className={columns[i].right ? 'right' : undefined}>
                {cell}
              </TableCell>
            ))}
          </TableRow>
        ))}
      </TableBody>
    </Table>
  )
}

/** Animate UI tabs used as a segmented control: the highlight slides between items. */
export function Segment({ label, value, items, onChange }) {
  return (
    <AriaTabs selectedKey={value} onSelectionChange={(key) => onChange(String(key))}>
      <TabList aria-label={label} className="seg">
        {items.map((item) => (
          <Tab key={item.value} id={item.value} className="seg-tab">
            {item.label}
          </Tab>
        ))}
      </TabList>
    </AriaTabs>
  )
}

export function Check({ checked, onChange, children }) {
  return (
    <Checkbox isSelected={checked} onChange={onChange} className="check">
      <span className="check-box">
        <svg
          data-slot="checkbox-indicator"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="3.5"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d="M5 12.5l4.5 4.5L19 7.5" />
        </svg>
      </span>
      <span>{children}</span>
    </Checkbox>
  )
}

export function Toggle({ label, checked, onChange }) {
  return (
    <Switch aria-label={label} isSelected={checked} onChange={onChange} className="switch">
      <span data-slot="switch-thumb" className="switch-thumb" />
    </Switch>
  )
}

/** Animate UI tooltip around any button. */
export function Hint({ text, children }) {
  return (
    <TooltipTrigger delay={300}>
      <Focusable>{children}</Focusable>
      <Tooltip className="hint" offset={8}>
        {text}
      </Tooltip>
    </TooltipTrigger>
  )
}
