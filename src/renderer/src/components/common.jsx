import BlurText from '../reactbits/BlurText/BlurText.jsx'
import { Badge } from './ui.jsx'
import { SEV, STATUS_LABEL } from '../lib/format.js'

export function SeverityBadge({ severity }) {
  return <Badge tone={severity}>{SEV[severity].label}</Badge>
}

export function StatusBadge({ status }) {
  return <Badge tone={status}>{STATUS_LABEL[status]}</Badge>
}

export function PageHeader({ title, description, children }) {
  return (
    <div className="row spread top wrap">
      <div className="stack stack--tight">
        <div className="page-title" role="heading" aria-level={1}>
          <BlurText key={title} text={title} delay={80} distance={16} stepDuration={0.25} />
        </div>
        {description && <p className="muted">{description}</p>}
      </div>
      {children}
    </div>
  )
}
