/**
 * Signs in at Payload's own REST endpoint, which sets the httpOnly
 * `payload-token` cookie itself: the page never handles the token. For the
 * sign-in form, and for an account just made or opened again.
 */
export async function signIn(username: string, password: string): Promise<'in' | 'refused' | 'lost'> {
  try {
    const response = await fetch('/api/users/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'same-origin',
      body: JSON.stringify({ username: username.trim(), password }),
    })
    return response.ok ? 'in' : 'refused'
  } catch {
    return 'lost'
  }
}
