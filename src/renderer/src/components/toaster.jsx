/* eslint-disable react-refresh/only-export-components -- the toaster instance and its component belong together */
// Board UI toasts, behind the small `toaster.create` call the app state uses.
import { toast, Toaster as BoardToaster } from '@/components/base/toast/toast'

const STATUS = { success: 'success', error: 'error', info: 'information' }

export const toaster = {
  create: ({ title, description, type, action, duration }) =>
    toast(title, {
      description,
      status: STATUS[type] || 'information',
      actions: action ? [{ label: action.label, onClick: action.onClick }] : undefined,
      duration
    })
}

export function Toaster() {
  return <BoardToaster limit={4} />
}
