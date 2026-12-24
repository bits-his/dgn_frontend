import { Component, type ErrorInfo, type ReactNode } from 'react'
import { reportClientError } from '@/lib/reportError'

type Props = { children: ReactNode }
type State = { failed: boolean }

export class ErrorBoundary extends Component<Props, State> {
  state: State = { failed: false }

  static getDerivedStateFromError() {
    return { failed: true }
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    reportClientError({
      message: error.message || 'Screen failed to load',
      stack: `${error.stack || ''}\n${info.componentStack || ''}`,
      path: window.location.pathname,
    })
  }

  render() {
    if (!this.state.failed) return this.props.children
    return (
      <div className="flex min-h-svh items-center justify-center p-6">
        <div className="w-full max-w-md rounded-2xl border border-zinc-200 bg-white p-6">
          <h1 className="text-lg font-semibold text-zinc-900">This screen could not load</h1>
          <p className="mt-2 text-sm text-zinc-600">The error was saved. Reload the page and try again.</p>
          <button
            type="button"
            className="mt-4 rounded-lg bg-zinc-900 px-3 py-2 text-sm font-medium text-white"
            onClick={() => window.location.reload()}
          >
            Reload
          </button>
        </div>
      </div>
    )
  }
}
