import {
  Activity,
  CalendarDays,
  CalendarRange,
  CheckSquare,
  Home,
  Palmtree,
  Settings,
  ShieldCheck,
  Users,
} from 'lucide-react'
import { NAV_LABELS, ROUTES } from '@/core/config/constants'

export interface NavItem {
  href: string
  label: string
  icon: typeof Home
}

export const SELF_SERVICE_NAV: NavItem[] = [
  { href: ROUTES.DASHBOARD, label: NAV_LABELS.HOME, icon: Home },
  { href: ROUTES.HOME, label: NAV_LABELS.WEEK, icon: CalendarRange },
  { href: ROUTES.MONTHLY, label: NAV_LABELS.MONTH, icon: CalendarDays },
  { href: ROUTES.LEAVE, label: NAV_LABELS.LEAVE, icon: Palmtree },
  { href: ROUTES.PEOPLE, label: NAV_LABELS.PEOPLE, icon: Users },
  { href: ROUTES.INSIGHTS, label: NAV_LABELS.REPORTS, icon: Activity },
  { href: ROUTES.SETTINGS, label: NAV_LABELS.SETTINGS, icon: Settings },
]

export const ORG_NAV: NavItem[] = [
  { href: ROUTES.APPROVALS, label: NAV_LABELS.APPROVALS, icon: CheckSquare },
  { href: ROUTES.ADMIN, label: NAV_LABELS.ADMIN, icon: ShieldCheck },
]

export const PUBLIC_AUTH_PATHS = ['/login', '/signup', '/verify-email', '/invite']

export function isRouteActive(pathname: string, href: string): boolean {
  if (href === '/') return pathname === '/'
  return pathname === href || pathname.startsWith(`${href}/`)
}
