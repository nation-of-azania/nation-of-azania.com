'use server'

import config from '@payload-config'
import { revalidatePath } from 'next/cache'
import { headers as nextHeaders } from 'next/headers'
import { APIError, getPayload, ValidationError } from 'payload'

import { setOwner, withdraw } from '@/lib/pressOffice'

/**
 * What a firm does from its own page: apply for a licence, say which company
 * owns the paper, publish an article or put up a link, and take one down
 * again. Each runs as the person
 * signed in, so the collections' own rules decide
 * (src/collections/PressLicences.ts, PressSubmissions.ts, NewsLinks.ts), and
 * their own words are shown when they refuse.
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

/** Which company owns the paper (`company`, its id), or none (empty). */
export async function nameOwner(_: PressFormState, formData: FormData): Promise<PressFormState> {
  const { payload, user } = await asked()
  if (!user) return signedOut
  const company = String(formData.get('company') ?? '')
  try {
    await setOwner(payload, user, company === '' ? null : Number(company) || -1)
  } catch (error) {
    return refused(error)
  }
  revalidatePath('/account/press')
  return { ok: true, message: company === '' ? 'Saved. The paper names no owner.' : 'Saved.' }
}

/** For a firm with its own website: a headline, a line and an address there, shown at once. */
export async function putLinkUp(_: PressFormState, formData: FormData): Promise<PressFormState> {
  const { payload, user } = await asked()
  if (!user) return signedOut
  const typed = Object.fromEntries(LINK_FIELDS.map((key) => [key, String(formData.get(key) ?? '').slice(0, 1000)])) as Record<(typeof LINK_FIELDS)[number], string>
  try {
    await payload.create({ collection: 'news-links', data: { ...typed, vow: formData.get('vow') === 'on', state: 'passed' }, overrideAccess: false, user, depth: 0 })
  } catch (error) {
    return { ...refused(error), typed }
  }
  revalidatePath('/account/press')
  return { ok: true, message: 'It’s in Azeegle News now.' }
}

export async function takeLinkDown(_: PressFormState, formData: FormData): Promise<PressFormState> {
  const { payload, user } = await asked()
  if (!user) return signedOut
  const down = await withdraw(payload, user, 'news-links', Number(formData.get('link')) || -1)
  revalidatePath('/account/press')
  return down ? { ok: true, message: 'It’s down.' } : { ok: false, message: 'It’s down already.' }
}

/** The article as it was last saved, up at once. */
export async function publishArticle(_: PressFormState, formData: FormData): Promise<PressFormState> {
  const { payload, user } = await asked()
  if (!user) return signedOut
  try {
    await payload.create({
      collection: 'press-submissions',
      data: { article: Number(formData.get('article')) || undefined, vow: formData.get('vow') === 'on', state: 'passed' },
      overrideAccess: false,
      user,
      depth: 0,
    })
  } catch (error) {
    return refused(error)
  }
  revalidatePath('/account/press')
  return { ok: true, message: 'Published.' }
}

export async function takeArticleDown(_: PressFormState, formData: FormData): Promise<PressFormState> {
  const { payload, user } = await asked()
  if (!user) return signedOut
  const down = await withdraw(payload, user, 'press-submissions', Number(formData.get('publication')) || -1)
  revalidatePath('/account/press')
  return down ? { ok: true, message: 'It’s down, and a draft again.' } : { ok: false, message: 'It’s down already.' }
}
