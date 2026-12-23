'use server'

import config from '@payload-config'
import { revalidatePath } from 'next/cache'
import { headers as nextHeaders } from 'next/headers'
import { APIError, getPayload, ValidationError } from 'payload'

/**
 * What a firm does from its own page: apply for a licence, hand an article
 * in, take one back. Each runs as the person signed in with access control
 * on, so the collections' own rules decide (src/collections/PressLicences.ts,
 * PressSubmissions.ts), and their own words are shown when they refuse.
 */

export type PressFormState = {
  ok: boolean
  message?: string
  /** Messages per field, keyed by the input's name. */
  errors?: Record<string, string>
  /** What was typed, given back when it wasn't accepted. */
  typed?: Record<string, string>
} | null

const FIELDS = ['name', 'motto', 'outlet', 'website', 'covers', 'home', 'people'] as const
const LINK_FIELDS = ['title', 'line', 'url'] as const

async function asked() {
  const payload = await getPayload({ config })
  const { user } = await payload.auth({ headers: await nextHeaders() }).catch(() => ({ user: null }))
  return { payload, user }
}

const signedOut: PressFormState = { ok: false, message: 'Your session has ended. Sign in again to continue.' }

function refused(error: unknown): NonNullable<PressFormState> {
  if (error instanceof ValidationError) {
    const errors = Object.fromEntries(error.data.errors.map((entry) => [entry.path, entry.message]))
    // One application at a time is kept by the database too, for two sent at once.
    if (errors.openKey) return { ok: false, message: 'That has been sent already.' }
    return { ok: false, errors, message: 'Some of this needs another look.' }
  }
  if (error instanceof APIError && error.isPublic) return { ok: false, message: error.message }
  return { ok: false, message: 'That didn’t work. Try again in a moment.' }
}

export async function applyForLicence(_: PressFormState, formData: FormData): Promise<PressFormState> {
  const { payload, user } = await asked()
  if (!user) return signedOut
  const typed = Object.fromEntries(FIELDS.map((key) => [key, String(formData.get(key) ?? '').slice(0, 1000)])) as Record<(typeof FIELDS)[number], string>
  try {
    await payload.create({ collection: 'press-licences', data: { ...typed, outlet: typed.outlet === 'website' ? 'website' : 'azeegle', state: 'applied' }, overrideAccess: false, user, depth: 0 })
  } catch (error) {
    return { ...refused(error), typed }
  }
  revalidatePath('/account/press')
  return { ok: true, message: 'Your application is with the Government.' }
}

/** For a firm with its own website: a headline, a line and an address there. */
export async function handLinkIn(_: PressFormState, formData: FormData): Promise<PressFormState> {
  const { payload, user } = await asked()
  if (!user) return signedOut
  const typed = Object.fromEntries(LINK_FIELDS.map((key) => [key, String(formData.get(key) ?? '').slice(0, 1000)])) as Record<(typeof LINK_FIELDS)[number], string>
  try {
    await payload.create({ collection: 'news-links', data: { ...typed, state: 'submitted' }, overrideAccess: false, user, depth: 0 })
  } catch (error) {
    return { ...refused(error), typed }
  }
  revalidatePath('/account/press')
  return { ok: true, message: 'Your link is with the Government.' }
}

export async function takeLinkBack(_: PressFormState, formData: FormData): Promise<PressFormState> {
  const { payload, user } = await asked()
  if (!user) return signedOut
  // As the site, since nobody but staff may search links by who handed them in; the conditions are the collection's own.
  const { docs } = await payload.delete({
    collection: 'news-links',
    where: { and: [{ id: { equals: Number(formData.get('link')) || -1 } }, { submittedBy: { equals: user.id } }, { state: { equals: 'submitted' } }] },
    depth: 0,
  })
  revalidatePath('/account/press')
  return docs.length ? { ok: true, message: 'It’s back with you.' } : { ok: false, message: 'It has been answered already.' }
}

export async function handArticleIn(_: PressFormState, formData: FormData): Promise<PressFormState> {
  const { payload, user } = await asked()
  if (!user) return signedOut
  try {
    await payload.create({
      collection: 'press-submissions',
      data: { article: Number(formData.get('article')) || undefined, message: String(formData.get('message') ?? '').trim().slice(0, 500) || undefined, state: 'submitted' },
      overrideAccess: false,
      user,
      depth: 0,
    })
  } catch (error) {
    return refused(error)
  }
  revalidatePath('/account/press')
  return { ok: true, message: 'Handed in.' }
}

export async function takeArticleBack(_: PressFormState, formData: FormData): Promise<PressFormState> {
  const { payload, user } = await asked()
  if (!user) return signedOut
  const { docs } = await payload.delete({
    collection: 'press-submissions',
    where: { and: [{ id: { equals: Number(formData.get('submission')) || -1 } }, { submittedBy: { equals: user.id } }, { state: { equals: 'submitted' } }] },
    overrideAccess: false,
    user,
    depth: 0,
  })
  revalidatePath('/account/press')
  return docs.length ? { ok: true, message: 'It’s back with you.' } : { ok: false, message: 'It has been answered already.' }
}
