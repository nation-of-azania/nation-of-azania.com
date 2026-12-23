import type { Answer, BusinessAct } from '@/lib/business'

/** One thing done at the desk: a request to /business/act (src/lib/business.ts), and its answer or why not. */
export type Refused = { message: string; field?: string }

export async function act(name: BusinessAct, sent: Record<string, unknown>): Promise<{ answer: Answer } | { refused: Refused }> {
  try {
    const response = await fetch('/business/act', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'same-origin',
      body: JSON.stringify({ act: name, ...sent }),
    })
    const body = (await response.json().catch(() => null)) as (Answer & Refused) | null
    if (response.ok && body) return { answer: body }
    return { refused: { message: body?.message ?? 'Something went wrong. Try again.', field: body?.field } }
  } catch {
    return { refused: { message: 'That didn’t reach us. Check your connection and try again.' } }
  }
}
