// fetch() waits as long as the connection stays open, so on bad wifi a request can hang for minutes and hold up
// whatever waits for it. This gives up after `ms`, counting the whole answer, not just its first line.
export async function fetchWithin(ms: number, url: string, init: RequestInit = {}): Promise<Response> {
  const abort = new AbortController()
  const timer = setTimeout(() => abort.abort(), ms)
  try {
    const res = await fetch(url, { ...init, signal: abort.signal })
    const empty = [204, 205, 304].includes(res.status)
    const body = empty ? null : await res.arrayBuffer()
    return new Response(body, { status: res.status, statusText: res.statusText, headers: res.headers })
  } catch (err) {
    if (abort.signal.aborted) throw new Error('Serveren svarte ikke. Sjekk nettet og prøv igjen.')
    throw err
  } finally {
    clearTimeout(timer)
  }
}
