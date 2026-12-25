import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Megaphone, AlertTriangle } from 'lucide-react'
import { api } from '@/lib/api'
import { useAuthStore } from '@/stores/auth-store'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'

type ActiveAnnouncement = {
  id: number
  title: string
  body: string
  priority: 'INFO' | 'IMPORTANT' | 'URGENT'
  endsAt?: string | null
}

export function AnnouncementBanner() {
  const user = useAuthStore((s) => s.user)
  const qc = useQueryClient()

  const query = useQuery({
    queryKey: ['announcements-active', user?.id],
    queryFn: async () => {
      const { data } = await api.get('/announcements/active')
      return (data.data || []) as ActiveAnnouncement[]
    },
    enabled: Boolean(user?.id) && !user?.isPlatformAdmin,
    refetchInterval: 60_000,
  })

  const dismiss = useMutation({
    mutationFn: async (id: number) => {
      await api.post(`/announcements/${id}/read`)
    },
    onSuccess: async () => {
      await qc.invalidateQueries({ queryKey: ['announcements-active'] })
    },
  })

  const memo = (query.data || [])[0]
  if (!memo) return null

  const urgent = memo.priority === 'URGENT'
  const important = memo.priority === 'IMPORTANT'
  const Icon = urgent ? AlertTriangle : Megaphone
  const remaining = Math.max(0, (query.data || []).length - 1)

  return (
    <Dialog open onOpenChange={(open) => { if (!open && !dismiss.isPending) dismiss.mutate(memo.id) }}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <div className="flex items-center gap-2">
            <span
              className={`flex size-8 shrink-0 items-center justify-center rounded-lg ${
                urgent
                  ? 'bg-rose-100 text-rose-700'
                  : important
                    ? 'bg-amber-100 text-amber-700'
                    : 'bg-sky-100 text-sky-700'
              }`}
            >
              <Icon className="size-4" />
            </span>
            <div className="min-w-0">
              <DialogTitle className="text-base">{memo.title}</DialogTitle>
              <DialogDescription className="text-[11px]">
                {memo.priority}
                {memo.endsAt ? ` · Expires ${new Date(memo.endsAt).toLocaleString()}` : ''}
                {remaining > 0 ? ` · ${remaining} more memo${remaining === 1 ? '' : 's'}` : ''}
              </DialogDescription>
            </div>
          </div>
        </DialogHeader>
        <p className="whitespace-pre-line text-sm text-slate-700">{memo.body}</p>
        <DialogFooter>
          <Button
            onClick={() => dismiss.mutate(memo.id)}
            disabled={dismiss.isPending}
          >
            {dismiss.isPending ? 'Saving…' : remaining > 0 ? 'Got it (next)' : 'Got it'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
