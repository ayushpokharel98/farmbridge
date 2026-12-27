import { useEffect, useState } from 'react'

type HealthState =
  | { status: 'checking' }
  | { status: 'ok'; database: string }
  | { status: 'error' }

function App() {
  const [health, setHealth] = useState<HealthState>({ status: 'checking' })

  useEffect(() => {
    const controller = new AbortController()

    fetch('/api/health/', { signal: controller.signal })
      .then(async (response) => {
        if (!response.ok) {
          throw new Error(`Health check returned ${response.status}`)
        }
        const data: { status?: string; database?: string } = await response.json()
        if (data.status === 'ok') {
          setHealth({ status: 'ok', database: data.database ?? 'connected' })
        } else {
          setHealth({ status: 'error' })
        }
      })
      .catch((error: unknown) => {
        if (error instanceof DOMException && error.name === 'AbortError') {
          return
        }
        setHealth({ status: 'error' })
      })

    return () => {
      controller.abort()
    }
  }, [])

  return (
    <main className="flex min-h-screen flex-col items-center justify-center bg-stone-50 px-6 text-stone-900">
      <div className="w-full max-w-md rounded-2xl border border-stone-200 bg-white p-10 text-center shadow-sm">
        <h1 className="text-4xl font-bold tracking-tight text-emerald-800">
          FarmBridge
        </h1>
        <p className="mt-3 text-base text-stone-600">
          Connecting agricultural businesses.
        </p>

        <div className="mt-8 inline-flex items-center gap-2 rounded-full border border-stone-200 bg-stone-50 px-4 py-1.5 text-sm font-medium">
          <span
            className={
              health.status === 'ok'
                ? 'h-2.5 w-2.5 rounded-full bg-emerald-500'
                : health.status === 'checking'
                  ? 'h-2.5 w-2.5 animate-pulse rounded-full bg-amber-400'
                  : 'h-2.5 w-2.5 rounded-full bg-red-500'
            }
          />
          <span className="text-stone-700">
            {health.status === 'ok'
              ? `API ok · DB ${health.database}`
              : health.status === 'checking'
                ? 'Checking API status…'
                : 'API unavailable'}
          </span>
        </div>
      </div>
    </main>
  )
}

export default App
