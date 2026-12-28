import { useCallback, useEffect, useState } from 'react'

export function useAsync<T>(
  fetcher: () => Promise<T>,
  deps: unknown[] = [],
  options?: { clearOnError?: boolean },
) {
  const [data, setData] = useState<T | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [nonce, setNonce] = useState(0)
  const clearOnError = options?.clearOnError ?? false

  // eslint-disable-next-line react-hooks/exhaustive-deps
  const run = useCallback(fetcher, deps)

  useEffect(() => {
    let active = true
    setLoading(true)
    setError(null)
    run()
      .then((result) => {
        if (active) setData(result)
      })
      .catch((err: Error) => {
        if (active) {
          if (clearOnError) setData(null)
          setError(err.message || 'Request failed')
        }
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [run, nonce, clearOnError])

  return { data, loading, error, reload: () => setNonce((value) => value + 1) }
}
