import { sql, type MigrateDownArgs, type MigrateUpArgs } from '@payloadcms/db-postgres'
import type { Payload, PayloadRequest } from 'payload'

/**
 * Content, not schema, and a correction of the record rather than a change
 * to it: Pesimkos was among the initiators of the Condorian Genocide, with
 * Its_Pandaz and Juizy1, from the first. The Severe Sanction List named him
 * a participant when it named those responsible (20261030_090000_severe_
 * sanction_list); here his entry, and that first change in the list's
 * changelog, say what they should have said all along: the reason the two
 * were given, and his place beside them.
 *
 * No change is written for it: the list is saved as the map's sync saves
 * it (`listSync`, which the changelog's hook passes over), and the first
 * change is corrected in place. The roster isn't touched; it points at the
 * entries by id, and his classes are as they were. Done only where his entry
 * still says "participant", so nothing happens a second time, or on a list
 * that has moved on.
 */

const SLUG = 'severe'
const NAME = 'Pesimkos'
const INITIATOR = 'Leader and initiator of the Condorian Genocide'
const PARTICIPANT = 'Participant in the Condorian Genocide'

type Entry = { id?: string | null; kind?: string | null; name?: string | null; reason?: string | null }
type Change = { kind?: string; name?: string; action?: string; reason?: string }

const log = (payload: Payload, message: string) => payload.logger.info(`[sanctions] ${message}`)
const named = (name: string | null | undefined) => (name ?? '').toLowerCase() === NAME.toLowerCase()

/** The rows with the named player's one moved to just after the last initiator's, its reason made theirs. */
function corrected<T extends { kind?: string | null; name?: string | null; reason?: string | null }>(rows: T[]): T[] | null {
  const at = rows.findIndex((row) => row.kind === 'player' && named(row.name) && row.reason === PARTICIPANT)
  if (at === -1) return null
  const row = { ...rows[at], reason: INITIATOR }
  const rest = rows.filter((_, index) => index !== at)
  const lastInitiator = rest.reduce((last, other, index) => (other.reason === INITIATOR ? index : last), -1)
  return [...rest.slice(0, lastInitiator + 1), row, ...rest.slice(lastInitiator + 1)]
}

async function correctList(payload: Payload, req: PayloadRequest) {
  const { docs } = await payload.find({ collection: 'lists', where: { slug: { equals: SLUG } }, limit: 1, depth: 0, req })
  const list = docs[0]
  if (!list) return log(payload, `no list "${SLUG}"; nothing to correct`)
  const entries = corrected((list.entries ?? []) as Entry[])
  if (!entries) return log(payload, `${NAME} isn't on the list as a participant; left as it is`)
  // As the sync saves it: no change is recorded (Lists → record passes over `listSync`).
  await payload.update({
    collection: 'lists',
    id: list.id,
    data: { entries: entries as never },
    depth: 0,
    context: { listSync: true },
    req,
  })
  log(payload, `${NAME} is an initiator on the list, beside the others`)
  return list.id
}

async function correctFirstChange(payload: Payload, req: PayloadRequest, list: number) {
  const { docs } = await payload.find({
    collection: 'list-changes',
    where: { and: [{ list: { equals: list } }, { source: { equals: 'edit' } }] },
    sort: 'at',
    limit: 1,
    depth: 0,
    req,
  })
  const first = docs[0]
  const entries = first ? corrected((first.entries ?? []) as Change[]) : null
  if (!first || !entries) return log(payload, `the list's first change doesn't name ${NAME} a participant; left as it is`)
  await payload.update({ collection: 'list-changes', id: first.id, data: { entries }, depth: 0, req })
  log(payload, `the list's first change names ${NAME} an initiator`)
}

export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  // Nothing to correct on a fresh database, and reading it through the local
  // API would expect columns that later migrations add.
  const { rows } = await db.execute(sql`SELECT EXISTS (SELECT 1 FROM "users") AS "any"`)
  if (!(rows[0] as { any?: boolean } | undefined)?.any) return
  const list = await correctList(payload, req)
  if (typeof list === 'number') await correctFirstChange(payload, req, list)
}

export async function down(_: MigrateDownArgs): Promise<void> {
  // A correction of the record: not undone.
}
