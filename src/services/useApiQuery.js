import { useEffect, useState } from 'react'
import { api } from './api'

export default function useApiQuery(path, token, revision, onUnauthorized) {
  const [snapshot, setSnapshot] = useState(null)
  const key = `${revision}:${path}`

  useEffect(() => {
    if (!path) return
    const controller = new AbortController()
    api(path, { token, signal: controller.signal }).then(data => {
      if (!controller.signal.aborted) setSnapshot({ key, data })
    }).catch(error => {
      if (controller.signal.aborted) return
      if (error.status === 401) onUnauthorized()
      else setSnapshot({ key, error: error.message })
    })
    return () => controller.abort()
  }, [path, token, key, onUnauthorized])

  return snapshot?.key === key ? snapshot : { loading: Boolean(path) }
}
