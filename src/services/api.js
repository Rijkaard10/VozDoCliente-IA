const apiBase = (import.meta.env.VITE_API_BASE_URL || '').trim().replace(/\/+$/, '') + '/api/v1'
const sessionKey = 'vozdocliente.session'

export async function api(path, { token, body, method = 'GET', signal } = {}) {
  let response
  try {
    response = await fetch(apiBase + path, {
      method,
      signal,
      headers: {
        ...(token && { Authorization: `Bearer ${token}` }),
        ...(body !== undefined && { 'Content-Type': 'application/json' }),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    })
  } catch (error) {
    if (signal?.aborted) throw error
    throw new Error('Não foi possível conectar à API. Tente novamente.')
  }
  if (response.status === 204) return
  const payload = await response.json().catch(() => null)
  if (!response.ok || !payload?.data) {
    const error = new Error(payload?.error?.message || 'A API não conseguiu concluir a operação.')
    error.status = response.status
    throw error
  }
  return payload.data
}

export function readToken() {
  try {
    const session = JSON.parse(sessionStorage.getItem(sessionKey))
    return session?.expiresAt > Date.now() ? session.token : null
  } catch {
    return null
  }
}

export function writeSession(session) {
  try {
    if (session) {
      sessionStorage.setItem(sessionKey, JSON.stringify({
        token: session.token,
        expiresAt: Date.now() + session.expires_in * 1000,
      }))
    } else {
      sessionStorage.removeItem(sessionKey)
    }
  } catch {
    // The signed-in experience can still run in the current page.
  }
}
