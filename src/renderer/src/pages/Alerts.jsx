import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { ShieldCheck, X } from 'lucide-react'
import { RiSearchLine } from '@remixicon/react'
import { RULE_META } from '@shared/ruleMeta.js'
import { api } from '../lib/api.js'
import { useApp } from '../state/AppState.jsx'
import { SeverityBadge, StatusBadge } from '../components/common.jsx'
import { Badge, Button, Pick, Segment } from '../components/ui.jsx'
import { Input } from '@/components/base/input/input'
import { Kbd } from '@/components/base/kbd/kbd'
import AnimatedList from '../reactbits/AnimatedList/AnimatedList.jsx'
import { useColors } from '../theme/useColors.js'
import { AlertDetail } from './AlertDetail.jsx'
import { EmptyHome } from './Overview.jsx'
import { fmtNum, fmtStampShort, SEV, STATUS_LABEL } from '../lib/format.js'

const SEVS = ['critical', 'high', 'medium', 'low']

export default function Alerts() {
  const { imports, activeId, alerts, summary, updateAlert, toast } = useApp()
  const { id } = useParams()
  const nav = useNavigate()
  const [params, setParams] = useSearchParams()
  const [search, setSearch] = useState('')
  const [sev, setSev] = useState(params.get('severity') || '')
  const [status, setStatus] = useState('open') // 'open' hides resolved
  const [sort, setSort] = useState('severity')
  const searchRef = useRef(null)
  const { theme, accent } = useColors()
  const rule = params.get('rule')

  const entity = params.get('entity')
  const [involved, setInvolved] = useState(null) // { entity, ids } for the entity filter

  const selectedId = id ? Number(id) : null

  useEffect(() => {
    if (!entity || !activeId) return
    let live = true
    setStatus('all')
    setSev('')
    setSearch('')
    api
      .listAlerts({ importId: activeId, entity })
      .then((r) => live && setInvolved({ entity, ids: new Set(r.rows.map((a) => a.id)) }))
      .catch(() => {})
    return () => {
      live = false
    }
  }, [entity, activeId])

  const counts = useMemo(() => {
    const c = { all: alerts.length }
    for (const s of SEVS) c[s] = alerts.filter((a) => a.severity === s).length
    c.open = alerts.filter((a) => a.status !== 'resolved').length
    c.resolved = alerts.length - c.open
    return c
  }, [alerts])

  const shown = useMemo(() => {
    const q = search.trim().toLowerCase()
    const list = alerts.filter((a) => {
      if (rule && a.ruleId !== rule) return false
      if (entity && !(involved?.entity === entity && involved.ids.has(a.id))) return false
      if (sev && a.severity !== sev) return false
      if (status === 'open' && a.status === 'resolved') return false
      if (status === 'resolved' && a.status !== 'resolved') return false
      if (q && !`${a.title} ${a.subject || ''} ${a.ruleId} ${a.summary}`.toLowerCase().includes(q))
        return false
      return true
    })
    list.sort((a, b) =>
      sort === 'time'
        ? a.firstT - b.firstT
        : SEV[a.severity].rank - SEV[b.severity].rank || a.firstT - b.firstT
    )
    return list
  }, [alerts, search, sev, status, sort, rule, entity, involved])

  // open the first alert automatically, so the detail panel is never empty
  useEffect(() => {
    if (!selectedId && shown.length)
      nav(`/alerts/${shown[0].id}${params.toString() ? '?' + params : ''}`, { replace: true })
  }, [selectedId, shown, nav, params])

  // resolving moves on to the next open alert, and can be taken back
  const changeStatus = useCallback(
    (alertId, next) => {
      const alert = alerts.find((a) => a.id === alertId)
      if (!alert || alert.status === next) return
      const query = params.toString() ? '?' + params : ''
      updateAlert(alertId, { status: next })
      if (next !== 'resolved') return
      const i = shown.findIndex((a) => a.id === alertId)
      const following = status === 'open' ? shown[i + 1] || shown[i - 1] : null
      if (following) nav(`/alerts/${following.id}${query}`)
      toast({
        title: `Marked ${STATUS_LABEL[next].toLowerCase()}`,
        body: alert.title,
        tone: 'ok',
        action: {
          label: 'Undo',
          onClick: () => {
            updateAlert(alertId, { status: alert.status })
            nav(`/alerts/${alertId}${query}`)
          }
        }
      })
    },
    [alerts, shown, status, params, updateAlert, nav, toast]
  )

  // J/K and arrows move, 1/2/3 set the status, / searches
  useEffect(() => {
    const onKey = (e) => {
      // already used by a control, or a dialog is in front
      if (e.defaultPrevented || document.querySelector('[role="dialog"], [role="alertdialog"]'))
        return
      const el = document.activeElement
      const typing =
        el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.isContentEditable)
      if (e.key === '/' && !typing) {
        e.preventDefault()
        searchRef.current?.focus()
        return
      }
      if (typing || e.ctrlKey || e.metaKey || e.altKey) return
      const i = shown.findIndex((a) => a.id === selectedId)
      if (['j', 'ArrowDown'].includes(e.key) && i < shown.length - 1) {
        e.preventDefault()
        nav(`/alerts/${shown[i + 1].id}${params.toString() ? '?' + params : ''}`)
      } else if (['k', 'ArrowUp'].includes(e.key) && i > 0) {
        e.preventDefault()
        nav(`/alerts/${shown[i - 1].id}${params.toString() ? '?' + params : ''}`)
      } else if (['1', '2', '3'].includes(e.key) && selectedId) {
        changeStatus(selectedId, ['new', 'investigating', 'resolved'][Number(e.key) - 1])
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [shown, selectedId, nav, params, changeStatus])

  if (imports === null) return null
  if (!imports.length) return <EmptyHome />

  const clearFilter = (name) => {
    params.delete(name)
    setParams(params, { replace: true })
  }

  const open = (alertId) => nav(`/alerts/${alertId}${params.toString() ? '?' + params : ''}`)

  return (
    <div className="alerts">
      <div className="alerts-side">
        <div className="alerts-tools">
          <div className="row spread">
            <h1 style={{ fontSize: 18 }}>Alerts</h1>
            <span className="small muted">
              {shown.length} of {fmtNum(alerts.length)}
            </span>
          </div>

          <Input
            ref={searchRef}
            size="small"
            aria-label="Search alerts"
            placeholder="Search title, user, IP"
            value={search}
            onChange={setSearch}
            leadingIcon={RiSearchLine}
            trailingAddon={search ? null : <Kbd>/</Kbd>}
          />

          <Segment
            label="Filter by status"
            items={[
              { value: 'open', label: `Open (${counts.open})` },
              { value: 'resolved', label: `Resolved (${counts.resolved})` },
              { value: 'all', label: 'All' }
            ]}
            value={status}
            onChange={setStatus}
          />

          <div className="row">
            <Pick
              label="Filter by severity"
              size="sm"
              options={[
                { value: 'any', label: 'Any severity' },
                ...SEVS.map((v) => ({ value: v, label: `${SEV[v].label} (${counts[v]})` }))
              ]}
              value={sev || 'any'}
              onChange={(v) => setSev(v === 'any' ? '' : v)}
            />
            <Pick
              label="Sort alerts"
              size="sm"
              options={[
                { value: 'severity', label: 'Sort by severity' },
                { value: 'time', label: 'Sort by time' }
              ]}
              value={sort}
              onChange={setSort}
            />
          </div>

          {[
            rule && ['rule', `${rule} · ${RULE_META.find((r) => r.id === rule)?.short}`],
            entity && ['entity', `Involving ${entity}`]
          ]
            .filter(Boolean)
            .map(([name, label]) => (
              <div key={name} className="row row--tight">
                <span className="small muted">Filtered by</span>
                <Badge tone="blue">{label}</Badge>
                <Button
                  size="sm"
                  iconOnly
                  leadingIcon={X}
                  aria-label={`Clear ${name} filter`}
                  onClick={() => clearFilter(name)}
                />
              </div>
            ))}
        </div>

        <div className="alerts-list">
          {shown.length === 0 ? (
            <div className="empty">
              <ShieldCheck size={28} />
              <p className="strong">{alerts.length === 0 ? 'No alerts' : 'Nothing matches'}</p>
              <p className="small">
                {alerts.length === 0
                  ? `None of the ${summary ? 8 - summary.skippedRules.length : 8} checks found anything in this file.`
                  : 'Loosen a filter, or search for something else.'}
              </p>
            </div>
          ) : (
            <AnimatedList
              className="fill"
              items={shown}
              theme={theme}
              accentColor={accent}
              frame={false}
              width="100%"
              maxHeight="none"
              radius={12}
              gap={8}
              fadeSize={24}
              animateOnce
              stagger={0.03}
              selectOnHover={false}
              enableArrowNavigation={false}
              followSelection
              selectedIndex={shown.findIndex((a) => a.id === selectedId)}
              onItemSelect={(a) => open(a.id)}
              renderItem={(a) => (
                <div
                  className={`grow alerts-item tone-${a.severity}${a.status === 'resolved' ? ' resolved' : ''}`}
                >
                  <span className="sev-stripe" aria-hidden="true" />
                  <div className="row row--tight wrap">
                    <SeverityBadge severity={a.severity} />
                    <span className="tiny muted">
                      {a.ruleId} · {fmtStampShort(a.firstT)}
                    </span>
                    <span className="row row--tight push">
                      {a.incident != null && <Badge tone="purple">Incident {a.incident}</Badge>}
                      {a.status !== 'new' && <StatusBadge status={a.status} />}
                    </span>
                  </div>
                  <p className="strong clamp2">{a.title}</p>
                  {a.subject && <p className="small muted truncate">{a.subject}</p>}
                </div>
              )}
            />
          )}
        </div>

        <div className="alerts-hint tiny muted">
          <span>
            <Kbd>J</Kbd> <Kbd>K</Kbd> move
          </span>
          <span>
            <Kbd>1</Kbd> <Kbd>2</Kbd> <Kbd>3</Kbd> set status
          </span>
        </div>
      </div>

      <div className="alerts-detail">
        {selectedId ? (
          <AlertDetail
            key={selectedId}
            alertId={selectedId}
            onStatus={(next) => changeStatus(selectedId, next)}
          />
        ) : (
          <div className="empty">
            <p className="strong">No alert selected</p>
            <p className="small">Pick one from the list.</p>
          </div>
        )}
      </div>
    </div>
  )
}
