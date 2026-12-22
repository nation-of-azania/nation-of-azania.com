import config from '@payload-config'
import { getPayload, type Payload } from 'payload'

/**
 * What the public pages read from the database, and what a failed read
 * means to them. The pages are cached and regenerated now and then (ISR).
 * When a regeneration throws, Next goes on serving the last good page and
 * tries again within half a minute of the next visit; when it's given an
 * empty answer it believes it, and a 404 or a bare front page takes the
 * good one's place until the next regeneration. So a read that fails must
 * throw. (Neon's free plan sleeps and wakes, and fails for a moment now and
 * then.) A record that isn't there is an answer, not a failure: look one up
 * by id with `disableErrors`, which gives null for it.
 *
 * The exception is `next build` before a database exists, which makes do
 * with empty answers, and says so. A production build has just migrated its
 * database (scripts/vercel-build.mjs), so it sets BUILD_NEEDS_DATABASE:
 * there a failed read fails the build, and the last deployment stays up,
 * rather than one with empty pages taking over.
 */
export async function fromDatabase<T>(read: (payload: Payload) => Promise<T>, withoutDatabase: T): Promise<T> {
  try {
    return await read(await getPayload({ config }))
  } catch (error) {
    if (!buildsWithoutDatabase()) throw error
    warnOnce(error)
    return withoutDatabase
  }
}

const buildsWithoutDatabase = (): boolean =>
  process.env.NEXT_PHASE === 'phase-production-build' && process.env.BUILD_NEEDS_DATABASE !== '1'

let warned = false

function warnOnce(error: unknown): void {
  if (warned) return
  warned = true
  const { message, cause } = error as { message?: string; cause?: { message?: string } }
  console.warn(`The database can’t be read, so pages are built empty: ${cause?.message ?? message ?? error}`)
}
