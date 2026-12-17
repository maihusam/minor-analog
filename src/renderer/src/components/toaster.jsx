/* eslint-disable react-refresh/only-export-components -- the toaster instance and its component belong together */
// Board UI toasts, behind the small `toaster.create` call the app state uses.
import { toast, Toaster as BoardToaster } from '@/components/base/toast/toast'

const STATUS = { success: 'success', error: 'error', info: 'information' }

const latest = {} // the newest toast of each group

export const toaster = {
  /** A toast with a `group` takes the place of the previous one in that group. */
  create: ({ title, description, type, action, duration, group }) => {
    if (group && latest[group]) toast.dismiss(latest[group])
    const id = toast(title, {
      description,
      status: STATUS[type] || 'information',
      actions: action ? [{ label: action.label, onClick: action.onClick }] : undefined,
      duration
    })
    if (group) latest[group] = id
  }
}

export function Toaster() {
  return <BoardToaster limit={4} />
}
