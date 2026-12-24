import { useEffect } from 'react'
import { useLocation } from 'react-router-dom'
import { recordActivity } from '@/lib/activityTrail'
import { reportClientError } from '@/lib/reportError'

function labelFor(target: EventTarget | null) {
  if (!(target instanceof Element)) return ''
  const node = target.closest('button, a, [role="button"], input, select, textarea')
  if (!node) return ''
  const text = (node.getAttribute('aria-label') || node.textContent || (node as HTMLInputElement).name || node.tagName).trim()
  return text.slice(0, 80)
}

export function ActivityTracker() {
  const location = useLocation()

  useEffect(() => {
    recordActivity('page', `Opened ${location.pathname}`, location.pathname)
  }, [location.pathname])

  useEffect(() => {
    const onClick = (event: MouseEvent) => {
      const label = labelFor(event.target)
      if (label) recordActivity('click', label)
    }
    const onSubmit = (event: Event) => {
      const form = event.target
      const label = form instanceof HTMLFormElement ? form.getAttribute('aria-label') || 'Submitted a form' : 'Submitted a form'
      recordActivity('submit', label)
    }
    const onError = (event: ErrorEvent) => {
      reportClientError({
        message: event.message || 'Page error',
        stack: event.error?.stack,
        path: window.location.pathname,
      })
    }
    const onRejection = (event: PromiseRejectionEvent) => {
      const reason = event.reason
      reportClientError({
        message: reason?.message || String(reason || 'Unhandled promise rejection'),
        stack: reason?.stack,
        path: window.location.pathname,
      })
    }

    window.addEventListener('click', onClick, true)
    window.addEventListener('submit', onSubmit, true)
    window.addEventListener('error', onError)
    window.addEventListener('unhandledrejection', onRejection)
    return () => {
      window.removeEventListener('click', onClick, true)
      window.removeEventListener('submit', onSubmit, true)
      window.removeEventListener('error', onError)
      window.removeEventListener('unhandledrejection', onRejection)
    }
  }, [])

  return null
}
