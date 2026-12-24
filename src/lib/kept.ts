import type { Payload } from 'payload'

/** The registered companies an account keeps, by name: what it may put on a place, and whose places' words are its to write. */
export async function companiesKept(payload: Payload, account: number): Promise<{ id: number; name: string }[]> {
  const { docs } = await payload.find({
    collection: 'companies',
    where: { and: [{ keeper: { equals: account } }, { state: { equals: 'registered' } }] },
    sort: 'name',
    limit: 0,
    pagination: false,
    depth: 0,
    select: { name: true },
    overrideAccess: true,
  })
  return docs.map(({ id, name }) => ({ id, name }))
}
