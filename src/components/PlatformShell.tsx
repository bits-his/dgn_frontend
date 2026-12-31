import { useState } from 'react'
import { NavLink, Outlet, useNavigate } from 'react-router-dom'
import {
  Building2,
  Activity,
  AlertTriangle,
  ClipboardList,
  CreditCard,
  Database,
  LayoutDashboard,
  LogOut,
  Menu,
  Shield,
  Users,
  X,
} from 'lucide-react'
import { useAuthStore } from '@/stores/auth-store'
import { cn } from '@/lib/utils'
import { BrandMark } from '@/components/BrandMark'

const nav = [
  { to: '/platform', label: 'Overview', icon: LayoutDashboard, end: true },
  { to: '/platform/factories', label: 'Factories', icon: Building2 },
  { to: '/platform/billing', label: 'Billing', icon: CreditCard },
  { to: '/platform/admins', label: 'Admins', icon: Users },
  { to: '/platform/analytics', label: 'Analytics', icon: Activity },
  { to: '/platform/errors', label: 'Errors', icon: AlertTriangle },
  { to: '/platform/db-health', label: 'DB Health', icon: Database },
  { to: '/platform/audit', label: 'Audit', icon: ClipboardList },
  { to: '/platform/security', label: 'Security', icon: Shield },
]

export function PlatformShell() {
  const logout = useAuthStore((s) => s.logout)
  const user = useAuthStore((s) => s.user)
  const navigate = useNavigate()
  const [mobileOpen, setMobileOpen] = useState(false)

  const sidebar = (
    <div className="flex h-full min-h-0 flex-col bg-[var(--bg-sidebar)] text-white">
      <div className="shrink-0 border-b border-white/10 px-5 py-5">
        <div className="flex items-center gap-3">
          <BrandMark size={44} alt="Factory Manager" className="rounded-xl" />
          <div>
            <p className="text-sm font-semibold tracking-tight">Factory Manager</p>
            <p className="text-xs text-zinc-400">Platform console</p>
          </div>
        </div>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-3 py-4">
        <p className="mb-2 px-3 text-[11px] font-semibold uppercase tracking-[0.14em] text-zinc-500">
          Console
        </p>
        <nav className="space-y-1">
          {nav.map((item) => {
            const Icon = item.icon
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                onClick={() => setMobileOpen(false)}
                className={({ isActive }) =>
                  cn(
                    'group flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-colors',
                    isActive
                      ? 'bg-[var(--bg-sidebar-active)] text-white shadow-inner'
                      : 'text-zinc-300 hover:bg-[var(--bg-sidebar-hover)] hover:text-white',
                  )
                }
              >
                {({ isActive }) => (
                  <>
                    <span
                      className={cn(
                        'flex size-8 items-center justify-center rounded-lg',
                        isActive ? 'bg-[var(--accent)] text-[#1a1205]' : 'bg-white/5 text-zinc-300',
                      )}
                    >
                      <Icon className="size-4" />
                    </span>
                    {item.label}
                  </>
                )}
              </NavLink>
            )
          })}
        </nav>
      </div>

      <div className="shrink-0 border-t border-white/10 p-3">
        <div className="mb-2 flex items-center justify-between gap-2 rounded-xl bg-white/5 px-3 py-2">
          <div className="min-w-0">
            <p className="truncate text-xs font-medium text-white">
              {user?.firstname} {user?.lastname}
            </p>
            <p className="truncate text-[10px] text-zinc-400">{user?.email}</p>
          </div>
          <span className="shrink-0 rounded bg-white/10 px-1.5 py-0.5 text-[10px] font-medium uppercase tracking-wide text-zinc-300">
            Admin
          </span>
        </div>
        <button
          type="button"
          className="dgn-btn dgn-btn-ghost w-full justify-start text-zinc-300 hover:bg-white/5 hover:text-white"
          onClick={() => {
            logout()
            navigate('/platform/login')
          }}
        >
          <LogOut className="size-4" />
          Sign out
        </button>
      </div>
    </div>
  )

  return (
    <div className="min-h-svh print:block lg:grid lg:grid-cols-[280px_1fr]">
      <aside className="dgn-print-hide sticky top-0 hidden h-svh overflow-hidden bg-[var(--bg-sidebar)] pt-safe lg:block">
        {sidebar}
      </aside>

      {mobileOpen && (
        <div className="dgn-print-hide fixed inset-0 z-50 lg:hidden">
          <button
            type="button"
            className="absolute inset-0 bg-black/50"
            aria-label="Close menu"
            onClick={() => setMobileOpen(false)}
          />
          <div className="absolute inset-y-0 left-0 w-[86%] max-w-80 overflow-hidden bg-[var(--bg-sidebar)] pt-safe pb-safe shadow-2xl">
            {sidebar}
          </div>
        </div>
      )}

      <div className="min-w-0 pb-safe">
        <header className="dgn-print-hide sticky top-0 z-20 border-b border-[var(--line)] bg-white/80 pt-safe backdrop-blur-md">
          <div className="flex items-center justify-between gap-3 px-4 py-3 sm:px-6">
            <div className="flex items-center gap-3">
              <button
                type="button"
                className="rounded-xl border border-[var(--line)] bg-white p-2 lg:hidden"
                onClick={() => setMobileOpen(true)}
              >
                {mobileOpen ? <X className="size-5" /> : <Menu className="size-5" />}
              </button>
              <div>
                <p className="text-sm font-semibold tracking-tight">Platform console</p>
                <p className="text-xs text-[var(--ink-muted)]">Factory accounts</p>
              </div>
            </div>
          </div>
        </header>
        <main className="px-0 py-0">
          <div className="mx-auto max-w-7xl">
            <Outlet />
          </div>
        </main>
      </div>
    </div>
  )
}
