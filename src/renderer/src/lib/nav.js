import { Activity, FileUp, FolderOpen, LayoutDashboard, ShieldAlert } from 'lucide-react'

// Main navigation. `keys` is the Ctrl/Cmd shortcut.
export const NAV = [
  { to: '/', label: 'Overview', icon: LayoutDashboard, end: true, keys: '1' },
  { to: '/timeline', label: 'Timeline', icon: Activity, keys: '2' },
  { to: '/alerts', label: 'Alerts', icon: ShieldAlert, keys: '3' },
  { to: '/cases', label: 'Cases', icon: FolderOpen, keys: '4' },
  { to: '/import', label: 'Import', icon: FileUp, keys: '5' }
]
