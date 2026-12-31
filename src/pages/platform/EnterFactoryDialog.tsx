import { useMemo, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { useMutation, useQuery } from '@tanstack/react-query'
import { LogIn, Search, ShieldCheck, UserCheck } from 'lucide-react'
import { api } from '@/lib/api'
import { useAuthStore } from '@/stores/auth-store'
import type { AuthUser } from '@/lib/auth'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'

export type EnterFactoryTarget = {
  id: number
  name: string
  slug?: string
} | null

type SupportUserRow = {
  id: number
  name: string
  email: string
  roleCode: string
  homeOrgId: number
  homeOrgName?: string | null
  outletCustomerId?: number | null
  isHome: boolean
  factoryCount?: number
}

export function EnterFactoryDialog({
  factory,
  onClose,
}: {
  factory: EnterFactoryTarget
  onClose: () => void
}) {
  const navigate = useNavigate()
  const location = useLocation()
  const enterImpersonation = useAuthStore((s) => s.enterImpersonation)
  const [search, setSearch] = useState('')
  const [pendingKey, setPendingKey] = useState<string | null>(null)
  const [err, setErr] = useState('')

  const usersQuery = useQuery({
    queryKey: ['platform-factory-users', factory?.id],
    enabled: Boolean(factory?.id),
    queryFn: async () => {
      const { data } = await api.get(`/platform/organizations/${factory!.id}/users`)
      return (Array.isArray(data?.data) ? data.data : []) as SupportUserRow[]
    },
  })

  const enterMutation = useMutation({
    mutationFn: async (body: { mode?: 'ADMIN_VIEW'; userId?: number; key: string }) => {
      setErr('')
      setPendingKey(body.key)
      const payload = body.mode ? { mode: body.mode } : { userId: body.userId }
      const { data } = await api.post(`/platform/organizations/${factory!.id}/impersonate`, payload)
      return data as { token: string; user: AuthUser }
    },
    onSuccess: (res) => {
      setPendingKey(null)
      onClose()
      enterImpersonation(res.token, res.user, location.pathname)
      navigate(res.user?.organization?.factoryType === 'GROUP' ? '/group' : '/')
    },
    onError: (e: unknown) => {
      setPendingKey(null)
      setErr(
        (e as { response?: { data?: { err?: string } } })?.response?.data?.err ||
          'Could not enter factory.',
      )
    },
  })

  const users = usersQuery.data || []
  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    if (!q) return users
    return users.filter(
      (u) =>
        u.name.toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q) ||
        u.roleCode.toLowerCase().includes(q) ||
        (u.homeOrgName || '').toLowerCase().includes(q),
    )
  }, [users, search])

  return (
    <Dialog
      open={Boolean(factory)}
      onOpenChange={(open) => {
        if (!open) {
          setSearch('')
          setErr('')
          setPendingKey(null)
          onClose()
        }
      }}
    >
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>Enter {factory?.name || 'factory'}</DialogTitle>
          <DialogDescription>
            Choose whether to enter with full Factory Admin rights or view as a specific user login.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-3">
          {/* Option 1: Full Admin Support View */}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50/70 p-3">
            <div className="flex min-w-0 items-start gap-2.5">
              <span className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-lg bg-amber-100 text-amber-800">
                <ShieldCheck className="size-4" />
              </span>
              <div className="min-w-0">
                <p className="text-xs font-semibold text-zinc-900">Factory Admin View (Full access)</p>
                <p className="text-[11px] text-zinc-600">
                  All factory menus and admin permissions without tying to a staff account.
                </p>
              </div>
            </div>
            <Button
              size="sm"
              className="h-8 gap-1.5 text-xs"
              disabled={enterMutation.isPending}
              onClick={() => enterMutation.mutate({ mode: 'ADMIN_VIEW', key: 'ADMIN_VIEW' })}
            >
              <LogIn className="size-3.5" />
              {pendingKey === 'ADMIN_VIEW' ? 'Entering…' : 'Enter as Admin'}
            </Button>
          </div>

          {/* Option 2: Specific Factory User Logins */}
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-semibold text-zinc-700">
                Or sign in as a factory user ({users.length})
              </p>
            </div>

            {users.length > 4 ? (
              <div className="relative">
                <Search className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-zinc-400" />
                <Input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search name, email, or role…"
                  className="h-8 pl-8 text-xs"
                />
              </div>
            ) : null}

            <div className="max-h-72 overflow-y-auto divide-y divide-slate-100 rounded-xl border border-slate-200 bg-white">
              {usersQuery.isLoading ? (
                <p className="p-3 text-xs text-zinc-500">Loading users…</p>
              ) : usersQuery.isError ? (
                <p className="p-3 text-xs text-rose-600">Could not load users for this factory.</p>
              ) : filtered.length === 0 ? (
                <p className="p-3 text-xs text-zinc-500">
                  {users.length === 0 ? 'No active user logins in this factory yet.' : 'No users match your search.'}
                </p>
              ) : (
                filtered.map((u) => {
                  const key = `user-${u.id}`
                  return (
                    <div key={u.id} className="flex items-center justify-between gap-3 px-3 py-2.5 hover:bg-slate-50/80">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <UserCheck className="size-3.5 shrink-0 text-zinc-400" />
                          <span className="truncate text-xs font-semibold text-zinc-900">{u.name}</span>
                          <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-slate-700">
                            {u.roleCode}
                          </span>
                          {u.outletCustomerId ? (
                            <span className="rounded bg-sky-50 px-1.5 py-0.5 text-[10px] font-medium text-sky-700">
                              Shop
                            </span>
                          ) : null}
                          {(u.factoryCount || 1) > 1 ? (
                            <span className="rounded bg-emerald-50 px-1.5 py-0.5 text-[10px] font-medium text-emerald-700">
                              {u.factoryCount} factories
                            </span>
                          ) : null}
                        </div>
                        <p className="mt-0.5 truncate text-[11px] text-zinc-500">
                          {u.email}
                          {!u.isHome && u.homeOrgName ? ` · Factory: ${u.homeOrgName}` : ''}
                        </p>
                      </div>
                      <Button
                        size="sm"
                        variant="outline"
                        className="h-7 shrink-0 gap-1 px-2.5 text-xs"
                        disabled={enterMutation.isPending}
                        onClick={() => enterMutation.mutate({ userId: u.id, key })}
                      >
                        <LogIn className="size-3" />
                        {pendingKey === key ? 'Entering…' : 'Enter'}
                      </Button>
                    </div>
                  )
                })
              )}
            </div>
          </div>

          {err ? <p className="rounded-lg bg-rose-50 px-3 py-2 text-xs text-rose-700">{err}</p> : null}
        </div>
      </DialogContent>
    </Dialog>
  )
}
