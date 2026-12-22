/** Sends a change to one of the site's own routes. Null when it went through, else what to say about it. */
export async function send(method: 'POST' | 'PATCH', url: string, body: unknown): Promise<string | null> {
  try {
    const response = await fetch(url, {
      method,
      headers: { 'Content-Type': 'application/json' },
      credentials: 'same-origin',
      body: JSON.stringify(body),
    })
    if (response.ok) return null
    const answer = (await response.json().catch(() => null)) as { message?: string; errors?: { message?: string }[] } | null
    return answer?.message ?? answer?.errors?.[0]?.message ?? 'Something went wrong. Try again in a moment.'
  } catch {
    return 'We couldn’t reach the site. Check your connection and try again.'
  }
}
