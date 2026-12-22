import type { Payload } from 'payload'

import type { User } from '@/payload-types'

/**
 * Who is signed in, for the pages made for that reader alone (the account,
 * live preview, GovSec). Payload answers a session it couldn't look up as
 * it does an ended one, with nobody, so for a moment without the database
 * a resident would be sent to sign in again, or told that their draft
 * isn't there. So when a session is sent and nobody comes of it, one small
 * read tells the two apart: it throws when the database is what failed,
 * and the reader gets the error page. Readers without a session cost
 * nothing.
 */
export async function signedIn(payload: Payload, headers: Headers): Promise<User | null> {
  const { user } = await payload.auth({ headers })
  if (user) return user as User
  if (/(?:^|;\s*)payload-token=/.test(headers.get('cookie') ?? '')) await payload.count({ collection: 'contexts' })
  return null
}
