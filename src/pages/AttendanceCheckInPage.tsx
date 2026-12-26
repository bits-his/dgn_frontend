import { useEffect, useRef, useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Fingerprint, Keyboard, Loader2 } from 'lucide-react'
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

/** One gate screen: scan or type a worker code, the shift running right now gets marked. */
export function AttendanceCheckInPage() {
  const qc = useQueryClient()
  const scanRef = useRef<HTMLInputElement>(null)
  const [code, setCode] = useState('')
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [showEnroll, setShowEnroll] = useState(false)
  const [workerId, setWorkerId] = useState('')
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

  const afterSuccess = async (text: string) => {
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
    setMessage('')
    setError('')
    try {
      const { data } = await api.post('/labour/attendance/scan', { code: next })
      await afterSuccess(data.message)
    } catch (err: unknown) {
      setError((err as { response?: { data?: { err?: string } } })?.response?.data?.err || 'Could not record that scan.')
    } finally {
      setBusy(false)
    }
  }

  const fingerprintCheckIn = async () => {
    setBusy(true)
    setMessage('')
    setError('')
    try {
      const { data } = await api.post('/labour/attendance/fingerprint/options')
      const assertion = await getFingerprint(data.data)
      const result = await api.post('/labour/attendance/fingerprint', assertion)
      await afterSuccess(result.data.message)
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
    setMessage('')
    setError('')
    try {
      const { data } = await api.post(`/labour/employees/${workerId}/fingerprint/options`)
      const credential = await createFingerprint(data.data)
      const result = await api.post(`/labour/employees/${workerId}/fingerprint`, credential)
      setMessage(result.data.message)
      await qc.invalidateQueries({ queryKey: ['labour-employees'] })
      await qc.invalidateQueries({ queryKey: ['attendance-checkin-workers'] })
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
      title="Gate check-in"
      description="Scan a worker code or fingerprint. The shift running right now is marked automatically."
    >
      <div className="mx-auto w-full max-w-3xl space-y-4">
        {/* Scan / type a code */}
        <section className="rounded-xl border border-zinc-200 bg-white p-4 space-y-3 sm:p-5">
          <div className="flex items-center gap-2 text-sm font-semibold text-zinc-900">
            <Keyboard className="size-4 text-zinc-500" />
            Worker code
          </div>
          <form
            className="flex gap-2"
            onSubmit={(event) => {
              event.preventDefault()
              scan()
            }}
          >
            <Input
              ref={scanRef}
              className="h-11 text-base"
              value={code}
              onChange={(e) => setCode(e.target.value)}
              placeholder="Scan or type code"
              autoComplete="off"
            />
            <Button type="submit" className="h-11 px-5 font-semibold" disabled={busy}>
              {busy ? <Loader2 className="size-4 animate-spin" /> : 'Check in'}
            </Button>
          </form>
          <p className="text-[11px] text-zinc-400">
            A USB barcode or RFID scanner that types the code and presses Enter works here directly.
          </p>
        </section>

        {/* Fingerprint + registration sit side-by-side on desktop */}
        <div className="grid gap-4 lg:grid-cols-2">
        {/* Fingerprint check-in */}
        <section className="rounded-xl border border-zinc-200 bg-white p-4 space-y-3 sm:p-5">
          <div className="flex items-center gap-2 text-sm font-semibold text-zinc-900">
            <Fingerprint className="size-4 text-zinc-500" />
            Fingerprint
          </div>
          {nativeReady ? (
            <>
              <Button variant="outline" className="h-11 w-full font-semibold" disabled={busy} onClick={fingerprintCheckIn}>
                {busy ? 'Waiting…' : 'Check in with fingerprint'}
              </Button>
              <p className="text-[11px] text-zinc-400">
                {enrolled} worker{enrolled === 1 ? '' : 's'} registered on this computer.
              </p>
            </>
          ) : (
            <p className="text-[11px] text-zinc-400">
              This browser has no fingerprint reader — use the worker code above.
            </p>
          )}
        </section>

        {/* Register fingerprints — collapsed by default to keep the gate clean */}
        {nativeReady ? (
          <section className="rounded-xl border border-zinc-200 bg-white p-4 space-y-3 sm:p-5">
            <button
              type="button"
              className="flex w-full items-center justify-between text-sm font-semibold text-zinc-900"
              onClick={() => setShowEnroll((prev) => !prev)}
            >
              Register a fingerprint
              <span className="text-[11px] font-medium text-zinc-400">{showEnroll ? 'Hide' : 'Open'}</span>
            </button>
            {showEnroll ? (
              <div className="space-y-3 border-t border-zinc-100 pt-3">
                <div className="space-y-1">
                  <Label className="text-xs font-medium">Worker</Label>
                  <Select value={workerId} onValueChange={setWorkerId}>
                    <SelectTrigger className="h-9 text-xs">
                      <SelectValue placeholder="Choose worker" />
                    </SelectTrigger>
                    <SelectContent>
                      {workerList.map((row) => (
                        <SelectItem key={row.id} value={String(row.id)}>
                          {row.name} · {row.employeeCode}
                          {row.fingerprintEnrolled ? ' · registered' : ''}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                {chosen ? (
                  <p className="text-[11px] text-zinc-400">
                    Gate code for this worker: <span className="font-semibold text-zinc-700">{chosen.employeeCode}</span>
                  </p>
                ) : null}
                <Button variant="outline" className="h-9 text-xs font-semibold" disabled={busy} onClick={enroll}>
                  Register fingerprint
                </Button>
              </div>
            ) : null}
          </section>
        ) : null}
        </div>

        {/* Single status banner */}
        {message ? (
          <p className="rounded-lg bg-emerald-50 border border-emerald-200 px-3 py-2 text-sm font-medium text-emerald-800">
            {message}
          </p>
        ) : null}
        {error ? (
          <p className="rounded-lg bg-red-50 border border-red-200 px-3 py-2 text-sm font-medium text-red-700">
            {error}
          </p>
        ) : null}
      </div>
    </PageLayout>
  )
}
