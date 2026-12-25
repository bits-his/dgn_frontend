import { useEffect, useRef, useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { api } from '@/lib/api'
import { PageLayout } from '@/components/PageLayout'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { createFingerprint, getFingerprint, webauthnAvailable } from '@/lib/webauthn'

type Worker = {
  id: number
  name: string
  employeeCode: string
  fingerprintEnrolled?: boolean
  isActive: boolean
}

export function AttendanceCheckInPage() {
  const qc = useQueryClient()
  const scanRef = useRef<HTMLInputElement>(null)
  const [code, setCode] = useState('')
  const [workerId, setWorkerId] = useState('')
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const nativeReady = webauthnAvailable()

  const workers = useQuery({
    queryKey: ['attendance-checkin-workers'],
    queryFn: async () => {
      const { data } = await api.get('/labour/employees')
      const rows = Array.isArray(data?.data) ? (data.data as Worker[]) : []
      return rows.filter((row) => row.isActive)
    },
  })

  useEffect(() => {
    scanRef.current?.focus()
  }, [])

  const noteSuccess = async (text: string) => {
    setMessage(text)
    setError('')
    setCode('')
    await qc.invalidateQueries({ queryKey: ['attendance'] })
    scanRef.current?.focus()
  }

  const scan = async (value = code) => {
    const next = value.trim()
    if (!next) return
    setBusy(true)
    try {
      const { data } = await api.post('/labour/attendance/scan', { code: next })
      await noteSuccess(data.message)
    } catch (err: unknown) {
      setMessage('')
      setError((err as { response?: { data?: { err?: string } } })?.response?.data?.err || 'Could not record that scan.')
    } finally {
      setBusy(false)
    }
  }

  const fingerprintCheckIn = async () => {
    setBusy(true)
    setError('')
    setMessage('')
    try {
      const { data } = await api.post('/labour/attendance/fingerprint/options')
      const assertion = await getFingerprint(data.data)
      const result = await api.post('/labour/attendance/fingerprint', assertion)
      await noteSuccess(result.data.message)
    } catch (err: unknown) {
      const apiError = (err as { response?: { data?: { err?: string } } })?.response?.data?.err
      setError(apiError || (err as Error).message || 'Fingerprint check-in did not complete.')
    } finally {
      setBusy(false)
    }
  }

  const enroll = async () => {
    if (!workerId) {
      setError('Choose the worker first.')
      return
    }
    setBusy(true)
    setError('')
    setMessage('')
    try {
      const { data } = await api.post(`/labour/employees/${workerId}/fingerprint/options`)
      const credential = await createFingerprint(data.data)
      const result = await api.post(`/labour/employees/${workerId}/fingerprint`, credential)
      setMessage(result.data.message)
      await qc.invalidateQueries({ queryKey: ['labour-employees'] })
    } catch (err: unknown) {
      const apiError = (err as { response?: { data?: { err?: string } } })?.response?.data?.err
      setError(apiError || (err as Error).message || 'Could not register that fingerprint.')
    } finally {
      setBusy(false)
    }
  }

  const workerList = Array.isArray(workers.data) ? workers.data : []
  const enrolled = workerList.filter((row) => row.fingerprintEnrolled).length
  const chosen = workerList.find((row) => String(row.id) === workerId)

  return (
    <PageLayout
      back
      backTo="/attendance"
      backLabel="Attendance"
      title="Check-in"
      description="The worker code is saved with the worker, so any computer signed in to this factory can check them in."
    >
      <div className="mx-auto max-w-xl space-y-6">
        <section className="space-y-3">
          <h2 className="text-sm font-semibold">Worker code</h2>
          <p className="text-sm text-zinc-600">
            Type the worker code, or leave this box focused and scan a USB scanner that types the code and presses Enter.
          </p>
          <form
            className="flex gap-2"
            onSubmit={(event) => {
              event.preventDefault()
              scan()
            }}
          >
            <Input
              ref={scanRef}
              value={code}
              onChange={(e) => setCode(e.target.value)}
              placeholder="Worker code"
              autoComplete="off"
            />
            <Button type="submit" disabled={busy}>
              Check in
            </Button>
          </form>
        </section>

        <section className="space-y-3 border-t border-[var(--line)] pt-5">
          <h2 className="text-sm font-semibold">Fingerprint on this computer</h2>
          <p className="text-sm text-zinc-600">
            {nativeReady
              ? `${enrolled} worker${enrolled === 1 ? '' : 's'} registered. A finger saved on this computer works on this computer. Register the worker again on each other computer, or use the worker code there.`
              : 'This browser cannot open a fingerprint reader. Use the worker code above.'}
          </p>
          <Button disabled={!nativeReady || busy} onClick={fingerprintCheckIn}>
            {busy ? 'Waiting…' : 'Scan fingerprint'}
          </Button>
        </section>

        <section className="space-y-3 border-t border-[var(--line)] pt-5">
          <h2 className="text-sm font-semibold">Register a fingerprint on this computer</h2>
          <label className="block space-y-1.5">
            <Label className="text-xs font-medium">Worker</Label>
            <Select value={workerId} onValueChange={setWorkerId}>
              <SelectTrigger className="h-9">
                <SelectValue placeholder="Choose worker" />
              </SelectTrigger>
              <SelectContent>
                {(workers.data || []).map((row) => (
                  <SelectItem key={row.id} value={String(row.id)}>
                    {row.name} · {row.employeeCode}
                    {row.fingerprintEnrolled ? ' · registered' : ''}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </label>
          {chosen ? (
            <p className="text-sm text-zinc-600">
              Worker code for this person: {chosen.employeeCode}
            </p>
          ) : null}
          <Button variant="outline" disabled={!nativeReady || busy} onClick={enroll}>
            Register fingerprint
          </Button>
        </section>

        {message && <p className="text-sm font-medium text-emerald-800">{message}</p>}
        {error && <p className="text-sm text-red-600">{error}</p>}
      </div>
    </PageLayout>
  )
}
