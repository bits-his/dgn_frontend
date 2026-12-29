import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Megaphone, Trash2 } from 'lucide-react'
import { api } from '@/lib/api'
import { PageLayout } from '@/components/PageLayout'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'

type AnnouncementRow = {
  id: number
  title: string
  body: string
  priority: 'INFO' | 'IMPORTANT' | 'URGENT'
  audience: string
  startsAt: string | null
  endsAt: string | null
  isActive: boolean
  readCount: number
  createdBy: string | null
  createdAt: string
}

export function AnnouncementsPage() {
  const qc = useQueryClient()
  const [title, setTitle] = useState('')
  const [body, setBody] = useState('')
  const [priority, setPriority] = useState<'INFO' | 'IMPORTANT' | 'URGENT'>('INFO')
  const [audience, setAudience] = useState('ALL')
  const [startsAt, setStartsAt] = useState('')
  const [endsAt, setEndsAt] = useState('')
  const [error, setError] = useState('')

  const listQuery = useQuery({
    queryKey: ['announcements-manage'],
    queryFn: async () => {
      const { data } = await api.get('/announcements')
      return (data.data || []) as AnnouncementRow[]
    },
  })

  const create = useMutation({
    mutationFn: async () => {
      await api.post('/announcements', {
        title,
        body,
        priority,
        audience,
        startsAt: startsAt || null,
        endsAt: endsAt || null,
      })
    },
    onSuccess: async () => {
      setTitle('')
      setBody('')
      setPriority('INFO')
      setAudience('ALL')
      setStartsAt('')
      setEndsAt('')
      setError('')
      await qc.invalidateQueries({ queryKey: ['announcements-manage'] })
      await qc.invalidateQueries({ queryKey: ['announcements-active'] })
    },
    onError: (err: unknown) => {
      setError((err as { response?: { data?: { err?: string } } })?.response?.data?.err || 'Could not post memo.')
    },
  })

  const toggleActive = useMutation({
    mutationFn: async ({ id, isActive }: { id: number; isActive: boolean }) => {
      await api.patch(`/announcements/${id}`, { isActive })
    },
    onSuccess: async () => {
      await qc.invalidateQueries({ queryKey: ['announcements-manage'] })
      await qc.invalidateQueries({ queryKey: ['announcements-active'] })
    },
  })

  const remove = useMutation({
    mutationFn: async (id: number) => {
      await api.delete(`/announcements/${id}`)
    },
    onSuccess: async () => {
      await qc.invalidateQueries({ queryKey: ['announcements-manage'] })
      await qc.invalidateQueries({ queryKey: ['announcements-active'] })
    },
  })

  const rows = listQuery.data || []

  return (
    <PageLayout
      title="Announcements"
      description="Post time-bound memos to staff and push alerts to their devices."
    >
      <div className="space-y-5">
        <form
          className="space-y-3 rounded-xl border border-slate-200 bg-white p-4"
          onSubmit={(e) => {
            e.preventDefault()
            setError('')
            create.mutate()
          }}
        >
          <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
            <Megaphone className="size-4" />
            New memo
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1">
              <Label htmlFor="memo-title">Title</Label>
              <Input
                id="memo-title"
                placeholder="e.g. Saturday maintenance shutdown"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                required
              />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div className="space-y-1">
                <Label>Priority</Label>
                <Select value={priority} onValueChange={(v) => setPriority(v as 'INFO' | 'IMPORTANT' | 'URGENT')}>
                  <SelectTrigger className="h-9">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="INFO">Info</SelectItem>
                    <SelectItem value="IMPORTANT">Important</SelectItem>
                    <SelectItem value="URGENT">Urgent</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1">
                <Label>Audience</Label>
                <Select value={audience} onValueChange={setAudience}>
                  <SelectTrigger className="h-9">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="ALL">All staff</SelectItem>
                    <SelectItem value="ADMIN,FACTORY_MANAGER">Managers & admins</SelectItem>
                    <SelectItem value="OPERATOR,HELPER,WORKER">Floor operators</SelectItem>
                    <SelectItem value="SALES_OFFICER,OUTLET_SELLER">Sales team</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
          </div>
          <div className="space-y-1">
            <Label htmlFor="memo-body">Message</Label>
            <Textarea
              id="memo-body"
              rows={2}
              placeholder="Write the announcement details…"
              value={body}
              onChange={(e) => setBody(e.target.value)}
              required
            />
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1">
              <Label htmlFor="memo-start">Show from (optional)</Label>
              <Input
                id="memo-start"
                type="datetime-local"
                value={startsAt}
                onChange={(e) => setStartsAt(e.target.value)}
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="memo-end">Expires at (optional)</Label>
              <Input
                id="memo-end"
                type="datetime-local"
                value={endsAt}
                onChange={(e) => setEndsAt(e.target.value)}
              />
            </div>
          </div>
          {error ? <p className="text-xs text-red-600">{error}</p> : null}
          <Button type="submit" disabled={create.isPending}>
            {create.isPending ? 'Posting…' : 'Post announcement'}
          </Button>
        </form>

        <section className="space-y-2">
          <h2 className="text-sm font-semibold text-slate-900">Posted memos ({rows.length})</h2>
          {listQuery.isError ? (
            <p className="rounded-lg border border-red-200 bg-red-50 px-3 py-3 text-sm text-red-700">
              Only admins and managers can view all memos.
            </p>
          ) : rows.length === 0 ? (
            <p className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-3 text-sm text-slate-600">
              No announcements posted yet.
            </p>
          ) : (
            <div className="space-y-2">
              {rows.map((row) => (
                <article
                  key={row.id}
                  className="flex flex-wrap items-start justify-between gap-3 rounded-xl border border-slate-200 bg-white p-3.5"
                >
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="text-sm font-semibold text-slate-900">{row.title}</p>
                      <span className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${
                        row.priority === 'URGENT'
                          ? 'bg-rose-50 text-rose-800'
                          : row.priority === 'IMPORTANT'
                            ? 'bg-amber-50 text-amber-800'
                            : 'bg-sky-50 text-sky-800'
                      }`}>
                        {row.priority}
                      </span>
                      {!row.isActive ? (
                        <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] text-slate-600">
                          Hidden
                        </span>
                      ) : null}
                    </div>
                    <p className="text-xs text-slate-700 whitespace-pre-line">{row.body}</p>
                    <p className="text-[11px] text-slate-500">
                      Audience: {row.audience} · {row.readCount} read
                      {row.endsAt ? ` · Expires ${new Date(row.endsAt).toLocaleString()}` : ''}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => toggleActive.mutate({ id: row.id, isActive: !row.isActive })}
                    >
                      {row.isActive ? 'Hide' : 'Show'}
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => remove.mutate(row.id)}
                      aria-label="Delete announcement"
                    >
                      <Trash2 className="size-3.5 text-rose-600" />
                    </Button>
                  </div>
                </article>
              ))}
            </div>
          )}
        </section>
      </div>
    </PageLayout>
  )
}
