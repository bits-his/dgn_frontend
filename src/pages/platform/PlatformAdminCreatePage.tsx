import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { api } from '@/lib/api'
import { PageLayout } from '@/components/PageLayout'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'

export function PlatformAdminCreatePage() {
  const navigate = useNavigate()
  const qc = useQueryClient()
  const [form, setForm] = useState({ firstname: '', lastname: '', email: '', password: '', confirm: '' })
  const [error, setError] = useState('')

  const createAdmin = useMutation({
    mutationFn: async () => {
      await api.post('/platform/admins', {
        firstname: form.firstname,
        lastname: form.lastname,
        email: form.email,
        password: form.password,
      })
    },
    onSuccess: async () => {
      await qc.invalidateQueries({ queryKey: ['platform-admins'] })
      navigate('/platform/admins')
    },
    onError: (err: unknown) => {
      setError((err as { response?: { data?: { err?: string } } })?.response?.data?.err || 'Could not create admin.')
    },
  })

  return (
    <PageLayout back backTo="/platform/admins" backLabel="Admins" title="Add admin">
      <form
        className="max-w-xl space-y-3"
        onSubmit={(event) => {
          event.preventDefault()
          setError('')
          if (!form.firstname.trim() || !form.email.trim()) {
            setError('Enter the admin name and email.')
            return
          }
          if (form.password.length < 10) {
            setError('Use a password of at least 10 characters with a letter and a number.')
            return
          }
          if (form.password !== form.confirm) {
            setError('The two passwords do not match.')
            return
          }
          createAdmin.mutate()
        }}
      >
        <p className="text-sm text-zinc-600">
          This login can create factories, change plans, and record subscription payments.
        </p>
        <div className="grid gap-2 sm:grid-cols-2">
          <Field label="First name" value={form.firstname} onChange={(firstname) => setForm((s) => ({ ...s, firstname }))} />
          <Field label="Last name" value={form.lastname} onChange={(lastname) => setForm((s) => ({ ...s, lastname }))} required={false} />
          <div className="sm:col-span-2">
            <Field label="Email" type="email" value={form.email} onChange={(email) => setForm((s) => ({ ...s, email }))} />
          </div>
          <Field label="Password" type="password" value={form.password} onChange={(password) => setForm((s) => ({ ...s, password }))} />
          <Field label="Confirm password" type="password" value={form.confirm} onChange={(confirm) => setForm((s) => ({ ...s, confirm }))} />
        </div>
        {error && <p className="text-xs text-red-600">{error}</p>}
        <div className="flex gap-2">
          <Button type="submit" disabled={createAdmin.isPending}>
            {createAdmin.isPending ? 'Creating…' : 'Create admin'}
          </Button>
          <Button type="button" variant="outline" onClick={() => navigate('/platform/admins')}>
            Cancel
          </Button>
        </div>
      </form>
    </PageLayout>
  )
}

function Field({
  label,
  value,
  onChange,
  type = 'text',
  required = true,
}: {
  label: string
  value: string
  onChange: (value: string) => void
  type?: string
  required?: boolean
}) {
  return (
    <label className="block space-y-1">
      <Label className="text-xs font-medium">{label}</Label>
      <Input type={type} value={value} onChange={(e) => onChange(e.target.value)} required={required} />
    </label>
  )
}
