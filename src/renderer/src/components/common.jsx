import { Badge } from './ui.jsx'
import { SEV, STATUS_LABEL } from '../lib/format.js'

export function SeverityBadge({ severity }) {
  return (
    <span className={`sev tone-${severity}`}>
      <span className="sev-dot" aria-hidden="true" />
      {SEV[severity].label}
    </span>
  )
}

export function StatusBadge({ status }) {
  return <Badge tone={status}>{STATUS_LABEL[status]}</Badge>
}

export function PageHeader({ title, description, children }) {
  return (
    <div className="row spread top wrap">
      <div className="stack stack--tight">
        <h1 className="page-title">{title}</h1>
        {description && <p className="muted">{description}</p>}
      </div>
      {children}
    </div>
  )
}
