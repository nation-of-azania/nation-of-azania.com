import {
  APIError,
  ValidationError,
  type AccessResult,
  type CollectionAfterChangeHook,
  type CollectionBeforeChangeHook,
  type CollectionBeforeOperationHook,
  type CollectionBeforeValidateHook,
  type CollectionConfig,
  type FieldAccess,
  type PayloadRequest,
  type Where,
} from 'payload'
import { BlocksFeature, lexicalEditor } from '@payloadcms/richtext-lexical'

import { hasRole, isEditorOrAdminField, type Role } from '../access'
import { branchOf, DAY_MS, isForeign, lastPublication, licenceFor, LIMITS, madeSince, refusal, writesFromAbroad } from '../access/press'
import { can, contextIdsWith, getScope, type Scope } from '../access/scope'
import { askOfSignedArticles } from '../access/unsigned'
import { contentBlocks } from '../blocks/config'
import { DESIGNS, defaultTypeOf, isDesign, isForeignDesign, isUnsignedDesign, TYPE_LABELS, typesOf } from '../contexts/designs'
import { isStyle, STYLES, styleOptions, styleSupports } from '../contexts/styles'
import { slugField } from '../fields/slug'
import { gazetteYearOf, numberOf, type EntryNumber } from '../gazette/record'
import { announceArticle } from '../lib/discord'
import { articlePath, livePreview, previewButton } from '../lib/preview'
import { refreshOnDelete, refreshWhenPublished } from '../hooks/refreshSite'
import { mediaIn } from '../press/licence'
import { PRESS_AT_WORK } from './PressSubmissions'

const idOf = (value: unknown): number | undefined =>
  typeof value === 'number' ? value : (value as { id?: number } | null | undefined)?.id

/** `in` with an empty list is rejected by some adapters; -1 matches nothing. */
const anyOf = (ids: number[]) => (ids.length ? ids : [-1])

/** Block types reserved for those who can publish (heavy interactive exhibits). */
const RESTRICTED_BLOCKS = new Set(['model3d', 'litematic'])

/** Count restricted blocks anywhere in a Lexical editor state, those within another block (a panel) among them. */
const countRestrictedBlocks = (node: unknown): number => {
  if (Array.isArray(node))
    return node.reduce((sum: number, child) => sum + countRestrictedBlocks(child), 0)
  if (node && typeof node === 'object') {
    const record = node as Record<string, unknown>
    const self = RESTRICTED_BLOCKS.has(record.blockType as string) ? 1 : 0
    return self + countRestrictedBlocks(Object.values(record))
  }
  return 0
}

const fieldError = (req: PayloadRequest, path: string, message: string) =>
  new ValidationError({ collection: 'articles', errors: [{ path, message }], req })

/**
 * Places the article in its context: the author must be allowed to write
 * there (trusted local calls without a user are exempt), the article takes the
 * context's design, and its type must be one of that design's types. A type
 * left over from a previous context falls back to the new design's default;
 * so does a style of its own that the new design can't wear.
 */
const applyContext: CollectionBeforeValidateHook = async ({ data, originalDoc, req }) => {
  if (!data) return data
  const contextId = idOf(data.context ?? originalDoc?.context)
  if (!contextId) return data // the required-field validation reports it

  const scope = await getScope(req)
  const contextChanged = contextId !== idOf(originalDoc?.context)
  if (req.user && contextChanged && !can(scope, contextId, 'write')) {
    throw fieldError(req, 'context', 'You don’t have access to write in that context.')
  }

  const design = scope.tree.designOf(contextId)
  data.design = design
  const type = data.type ?? originalDoc?.type
  const typePickedNow = data.type !== undefined && data.type !== originalDoc?.type
  if (!type || !typesOf(design).includes(type)) {
    if (type && typePickedNow) {
      throw fieldError(req, 'type', `“${TYPE_LABELS[type as keyof typeof TYPE_LABELS] ?? type}” isn’t a type of this context.`)
    }
    data.type = defaultTypeOf(design)
  }

  // Context styles come with the context; only open styles are picked per article.
  const style = data.style !== undefined ? data.style : originalDoc?.style
  if (isStyle(style) && !(STYLES[style].open && styleSupports(style, design))) {
    if (data.style !== undefined && data.style !== originalDoc?.style) {
      throw fieldError(req, 'style', `${STYLES[style].label} comes with its context; it can’t be picked here.`)
    }
    data.style = null
  }
  return data
}

const DRAFT_SAVE = 'azaniaDraftSave'
/** The article of a foreign firm that staff are unpublishing in this save. */
const TAKEN_DOWN = 'azaniaTakenDown'

/** Notes whether a save is of a draft, beside what is published, or of the published article itself: the hooks aren't told. */
const noteDraftSave: CollectionBeforeOperationHook = ({ args, operation, req }) => {
  if (operation === 'update' || operation === 'updateByID' || operation === 'restoreVersion') {
    req.context[DRAFT_SAVE] = (args as { draft?: boolean } | undefined)?.draft === true
  }
  return args
}

/** Members always write as themselves, whoever they say they are. */
const signAsSelf: CollectionBeforeValidateHook = ({ data, operation, req }) => {
  if (data && operation === 'create' && req.user && !hasRole(req.user, 'editor', 'admin')) data.author = req.user.id
  return data
}

/**
 * Who may publish: staff, and members granted Publish (or Manage) on the
 * article's context. Everyone else saves drafts for them to review. The heavy
 * exhibit blocks follow the same line.
 */
const enforcePublishing: CollectionBeforeChangeHook = async ({ data, operation, originalDoc, req }) => {
  if (!req.user) return data
  // A licensed firm's own article, published by its writer through its record, which has checked it (PressSubmissions.ts).
  if (operation === 'update' && req.context[PRESS_AT_WORK] === idOf(originalDoc?.id)) return data
  const scope = await getScope(req)
  const contextId = idOf(data.context ?? originalDoc?.context)
  /** Where a licensed firm's writer publishes instead, since Payload's own button is on their page too. */
  const fromAbroad = isForeign(scope, contextId) && 'Your firm publishes with the box in the press desk, beside the article. Save a draft first, then publish it there.'
  // `originalDoc` is the latest draft: whether the article is up is on its own row.
  if (operation === 'update' && !scope.staff && !req.context[DRAFT_SAVE]) {
    const stored = await req.payload.db.findOne<{ id: number; _status?: string; context?: unknown }>({ collection: 'articles', where: { id: { equals: originalDoc?.id } }, req })
    if (stored?._status === 'published' && !can(scope, idOf(stored.context), 'publish')) {
      throw new APIError(fromAbroad || 'This article is published. Save your changes as a draft, for someone who can publish here to read.', 403, null, true)
    }
  }
  if (can(scope, contextId, 'publish')) return data

  if (data._status === 'published') {
    throw new APIError(
      fromAbroad || 'You can write drafts in this context but not publish them. Save a draft and ask someone who can publish here to review it.',
      403,
    )
  }
  const before = countRestrictedBlocks(originalDoc?.content ?? null)
  const after = countRestrictedBlocks(data.content ?? null)
  if (after > before) {
    throw new APIError('The 3D model and Litematica blocks need publishing access in this context.', 403)
  }
  return data
}

/**
 * Azeegle News, the branches where foreign firms write
 * (src/collections/PressLicences.ts). Only a licensed firm's own people
 * write there, while its licence is in force, and every article is under
 * that licence, which readers see on it. They publish through its record
 * alone, where they confirm what that asks (PressSubmissions.ts): from the
 * scope (src/access/scope.ts) they have only drafts there. Staff publish
 * nothing the firm hasn't published itself before, so they can only put
 * back what was taken down. A trusted call without a user is exempt.
 */
const keepPressRules: CollectionBeforeChangeHook = async ({ data, operation, originalDoc, req }) => {
  if (!req.user) return data
  const scope = await getScope(req)
  const from = operation === 'update' ? idOf(originalDoc?.context) : undefined
  const to = idOf(data.context ?? originalDoc?.context)
  const id = operation === 'update' ? idOf(originalDoc?.id) : undefined
  if (operation === 'create' && !scope.staff && (await writesFromAbroad(req)) && (await madeSince(req, 'articles', 'author', DAY_MS)) >= LIMITS.articles) {
    throw refusal(`${LIMITS.articles} new articles in a day is the most. Go on with one you’ve begun.`, 429)
  }
  if (!isForeign(scope, to)) return data

  const branch = branchOf(scope.tree, to)
  if (branch == null) throw fieldError(req, 'context', 'Choose a nation’s branch: nothing is published in Azeegle News itself.')
  const author = idOf(data.author ?? originalDoc?.author)
  const placed = operation === 'create' || from !== to || author !== idOf(originalDoc?.author)
  const current = idOf(originalDoc?.licence)
  // An article stays its firm's, also once its writer has left; only a new place or a new writer asks for a licence anew.
  const licence =
    !placed && current != null
      ? await req.payload.findByID({ collection: 'press-licences', id: current, depth: 0, disableErrors: true, req })
      : author == null
        ? null
        : await licenceFor(req, branch, author, current)
  if (!licence) throw fieldError(req, 'context', 'Only the people of a firm licensed for this branch write in it.')
  data.licence = licence.id
  if (!scope.staff) {
    // Taking down what's up is theirs also while the licence is suspended.
    const goesDown = req.context[PRESS_AT_WORK] === id && id != null && data._status === 'draft'
    if (licence.state !== 'granted' && !goesDown) throw refusal(`The licence of ${licence.name} isn’t in force.`)
    // The date is the day it's published, or as staff set it.
    data.publishedAt = originalDoc?.publishedAt ?? null
  }
  if (data._status === 'published') {
    if (licence.state !== 'granted') throw refusal(`The licence of ${licence.name} is ${licence.state}, so nothing of it is published.`, 400)
    const last = await lastPublication(req, id ?? -1)
    if (!last || last.state === 'withdrawn') throw refusal(`${licence.name} hasn’t published this article. That’s its writer’s to do.`, 400)
  } else if (id != null && !req.context[DRAFT_SAVE] && !req.context[PRESS_AT_WORK]) {
    // Staff unpublish it with its own buttons: whether it's up now is on its own row, not on its latest draft.
    const stored = await req.payload.db.findOne<{ id: number; _status?: string }>({ collection: 'articles', where: { id: { equals: id } }, req })
    if (stored?._status === 'published') req.context[TAKEN_DOWN] = id
  }
  return data
}

/** A picture held for a foreign firm is nobody else's to use, by its number or otherwise: publishing it would release it. */
const keepHeldPictures: CollectionBeforeChangeHook = async ({ data, req }) => {
  if (!req.user || hasRole(req.user, 'editor', 'admin')) return data
  const pictures = [...mediaIn(data.content), idOf(data.featuredImage)].filter((id): id is number => id != null)
  if (pictures.length === 0) return data
  const { totalDocs } = await req.payload.count({
    collection: 'media',
    where: { and: [{ id: { in: pictures } }, { held: { equals: true } }, { uploadedBy: { not_equals: req.user.id } }] },
    req,
  })
  if (totalDocs > 0) throw refusal('One of these pictures isn’t yours to use yet.')
  return data
}

/**
 * Published: pictures held until then (src/collections/Media.ts) are held no
 * longer. And the record of a foreign firm's article (PressSubmissions.ts)
 * says how it stands, also when staff take the article down or put it back
 * with its own buttons: what they took down, its writer doesn't put back.
 */
const settlePress: CollectionAfterChangeHook = async ({ doc, req }) => {
  if (doc._status !== 'published') {
    if (req.context[TAKEN_DOWN] === doc.id) {
      req.context[TAKEN_DOWN] = undefined
      await settleRecord(req, doc.id, 'returned')
    }
    return doc
  }
  const pictures = [...mediaIn(doc.content), idOf(doc.featuredImage)].filter((id): id is number => id != null)
  if (pictures.length > 0) {
    const { docs } = await req.payload.find({
      collection: 'media',
      where: { and: [{ id: { in: pictures } }, { held: { equals: true } }] },
      pagination: false,
      limit: 0,
      depth: 0,
      select: { alt: true },
      req,
    })
    for (const { id } of docs) await req.payload.db.updateOne({ collection: 'media', id, data: { held: false }, req, returning: false })
  }
  if (isForeignDesign(doc.design) && !req.context[PRESS_AT_WORK]) await settleRecord(req, doc.id, 'passed')
  return doc
}

async function settleRecord(req: PayloadRequest, article: number, state: 'passed' | 'returned'): Promise<void> {
  const last = await lastPublication(req, article)
  if (!last || last.state === state) return
  req.context[PRESS_AT_WORK] = article
  try {
    await req.payload.update({ collection: 'press-submissions', id: last.id, data: { state, note: null }, depth: 0, req })
  } finally {
    req.context[PRESS_AT_WORK] = undefined
  }
}

const ANNOUNCE = 'azaniaAnnounce'

/**
 * The first time an article goes live it gets `announcedAt`, and, when a
 * signed-in person published it, a Discord announcement is queued for after
 * the save (src/lib/discord.ts). The stored row decides "first": it holds the
 * published version, whatever draft the editor was working from.
 */
const markFirstPublication: CollectionBeforeChangeHook = async ({ data, originalDoc, req }) => {
  if (data._status !== 'published') return data
  const id = idOf(originalDoc?.id)
  const stored =
    id != null
      ? await req.payload.db.findOne<{ id: number; announcedAt?: string | null }>({
          collection: 'articles',
          where: { id: { equals: id } },
          req,
        })
      : null
  if (stored?.announcedAt) {
    data.announcedAt = stored.announcedAt
    return data
  }
  data.announcedAt = new Date().toISOString()
  const slug = data.slug ?? originalDoc?.slug
  if (req.user && slug) {
    const queued = (req.context[ANNOUNCE] as Set<string> | undefined) ?? new Set<string>()
    req.context[ANNOUNCE] = queued.add(slug)
  }
  return data
}

/** The next free number of a year in the Gazette. Unpublished entries keep theirs, so they count. */
async function nextNumber(req: PayloadRequest, year: number): Promise<EntryNumber> {
  const { docs } = await req.payload.find({
    collection: 'articles',
    where: { gazetteYear: { equals: year } },
    sort: '-gazetteNumber',
    limit: 1,
    pagination: false,
    depth: 0,
    select: { gazetteNumber: true },
    req,
  })
  return { year, number: (docs[0]?.gazetteNumber ?? 0) + 1 }
}

/**
 * The Gazette numbers its entries by the year. An article gets its number
 * the first time it is published in the Gazette, by the year of its date,
 * and keeps it through everything after: another date, a move to another
 * office, being unpublished and published again. No request sets it (the
 * fields can't be written), and a copy or an old version restored doesn't
 * bring one along. Two published in the same moment can't share one either:
 * the pair is unique in the database, and the second save says so.
 */
const numberEntry: CollectionBeforeChangeHook = async ({ data, operation, originalDoc, req }) => {
  const id = operation === 'update' ? idOf(originalDoc?.id) : undefined
  const published = data._status === 'published' && (data.design ?? originalDoc?.design) === 'gazette'
  let entry = id != null ? numberOf(originalDoc) : null
  // The version being edited may be older than the number: the stored row decides. A draft never published has none to look for.
  if (!entry && id != null && (published || originalDoc?.announcedAt)) {
    entry = numberOf(
      await req.payload.db.findOne<{ id: number; gazetteYear?: number | null; gazetteNumber?: number | null }>({
        collection: 'articles',
        where: { id: { equals: id } },
        req,
      }),
    )
  }
  if (!entry && published) entry = await nextNumber(req, gazetteYearOf(data.publishedAt ?? new Date()))
  data.gazetteYear = entry?.year ?? null
  data.gazetteNumber = entry?.number ?? null
  return data
}

const announceFirstPublication: CollectionAfterChangeHook = async ({ doc, req }) => {
  const queued = req.context[ANNOUNCE] as Set<string> | undefined
  if (doc._status === 'published' && queued?.delete(doc.slug)) await announceArticle(req.payload, doc)
  return doc
}

/** Stamp publishedAt the first time an article is published. */
const stampPublishedAt: CollectionBeforeChangeHook = ({ data }) => {
  if (data?._status === 'published' && !data.publishedAt) {
    data.publishedAt = new Date().toISOString()
  }
  return data
}

/**
 * Profiles a byline may use: one of the author's own, or a shared (ownerless)
 * profile for those who can publish here, made for this context or one above
 * it. "IPaaat, Co-Leader" made for Government can sign anything in Government
 * and its ministries; a delegate's profile made for International can't.
 *
 * As alternatives, each a flat list of conditions (`extra` added to each),
 * to be joined with `or`, rather than nested: the byline field's menu sends
 * its filter as a form, which Payload reads at most ten brackets deep
 * (createPayloadRequest), and wraps it in two of its own. Nested deeper, the
 * owner's conditions came apart, and the menu was refused with a 400.
 */
const bylineChoices = (
  scope: Scope,
  authorId: number | undefined,
  contextId: number | undefined,
  trusted: boolean,
  extra: Where[] = [],
): Where[] => {
  const contexts = contextId ? scope.tree.ancestors(contextId).map((context) => context.id) : []
  const shared = trusted || can(scope, contextId, 'publish')
  const owners: Where[] = shared
    ? [{ owner: { exists: false } }, ...(authorId ? [{ owner: { equals: authorId } }] : [])]
    : [{ owner: { equals: authorId ?? -1 } }]
  return owners.map((owner) => ({ and: [...extra, { contexts: { in: anyOf(contexts) } }, owner] }))
}

/**
 * Keeps the byline consistent with the author and context. A byline picked in
 * this request must be one of the allowed active profiles (checked here, not
 * only by filterOptions, which Payload skips on draft saves). Otherwise the
 * author's first matching profile fills an empty byline, and replaces a saved
 * one that no longer fits because the author or context changed; a saved
 * byline whose profile was merely switched off stays. An underground paper's
 * writers sign only when they say so: there, an empty byline stays empty.
 */
const applyDefaultByline: CollectionBeforeValidateHook = async ({ data, originalDoc, req }) => {
  if (!data) return data
  const scope = await getScope(req)
  const contextId = idOf(data.context ?? originalDoc?.context)
  const authorId = idOf(data.author ?? originalDoc?.author)
  const bylineId = idOf(data.byline !== undefined ? data.byline : originalDoc?.byline)
  const pickedNow = data.byline !== undefined && bylineId !== idOf(originalDoc?.byline)
  const fits = async (extra: Where[]) =>
    (
      await req.payload.count({
        collection: 'profiles',
        where: { and: [{ id: { equals: bylineId } }, { or: bylineChoices(scope, authorId, contextId, !req.user, extra) }] },
        req,
      })
    ).totalDocs > 0

  if (bylineId && pickedNow) {
    if (await fits([{ active: { equals: true } }])) return data
    throw fieldError(
      req,
      'byline',
      'Choose one of the author’s active profiles for this context (those who can publish here may also use a shared one).',
    )
  }
  if (bylineId && (await fits([]))) return data

  if (!authorId || !contextId || isUnsignedDesign(scope.tree.designOf(contextId))) {
    data.byline = null
    return data
  }
  const { docs } = await req.payload.find({
    collection: 'profiles',
    where: {
      or: bylineChoices(scope, authorId, contextId, false, [{ active: { equals: true } }, { owner: { equals: authorId } }]),
    },
    sort: 'createdAt',
    limit: 1,
    depth: 0,
    req,
  })
  data.byline = docs[0]?.id ?? null
  return data
}

/** Field access: those who can publish in the article's context. */
const canPublishHere: FieldAccess = async ({ req, data, doc }) =>
  can(await getScope(req), idOf(data?.context ?? doc?.context), 'publish')

/**
 * Field access: which account wrote an article. The site credits the byline,
 * and an underground paper's may be nobody, so there the account is for the
 * writer, those who run the paper and staff. A request that leaves the design
 * out is refused as well, or leaving it out would be the way around this.
 */
const canSeeAuthor: FieldAccess = async ({ req, doc }) => {
  if (hasRole(req.user, 'editor', 'admin')) return true
  // Asked of the field in general (a filter, a new article's form): members only.
  if (!doc) return Boolean(req.user)
  if (isDesign(doc.design) && !isUnsignedDesign(doc.design)) return true
  if (!req.user) return false
  return idOf(doc.author) === req.user.id || can(await getScope(req), idOf(doc.context), 'publish')
}

/** Field access: nobody's to write. */
const never: FieldAccess = () => false

/** Admin condition: fields only the Gazette's entries have. */
const inTheGazette = (data: { design?: unknown } | null | undefined): boolean => data?.design === 'gazette'

export const Articles: CollectionConfig = {
  slug: 'articles',
  admin: {
    useAsTitle: 'title',
    defaultColumns: ['title', 'context', 'type', 'author', '_status', 'publishedAt'],
    group: 'Content',
    description: 'Everything published in a context: decrees, news, standards, case studies…',
    livePreview: livePreview(articlePath),
    preview: previewButton(articlePath),
  },
  access: {
    read: async ({ req }): Promise<AccessResult> => {
      if (!req.user) return { _status: { equals: 'published' } }
      const scope = await getScope(req)
      if (scope.staff) return true
      // Members also see their own drafts, and every draft where they publish (to review them).
      return {
        or: [
          { _status: { equals: 'published' } },
          { author: { equals: req.user.id } },
          { context: { in: anyOf(contextIdsWith(scope, 'publish')) } },
        ],
      }
    },
    // Every past save, drafts included. Payload lets anyone signed in read these unless told: only the writer, and those who publish there.
    readVersions: async ({ req }): Promise<AccessResult> => {
      if (!req.user) return false
      const scope = await getScope(req)
      if (scope.staff) return true
      return {
        or: [
          { 'version.author': { equals: req.user.id } },
          { 'version.context': { in: anyOf(contextIdsWith(scope, 'publish')) } },
        ],
      }
    },
    create: async ({ req }) => {
      if (!req.user) return false
      const scope = await getScope(req)
      return contextIdsWith(scope, 'write').length > 0
    },
    update: async ({ req }): Promise<AccessResult> => {
      if (!req.user) return false
      const scope = await getScope(req)
      if (scope.staff) return true
      const writable = contextIdsWith(scope, 'write')
      return {
        or: [
          {
            and: [
              { author: { equals: req.user.id } },
              { context: { in: anyOf(writable) } },
            ],
          },
          // Their own draft before it has a context: autosave makes it the moment the editor opens,
          // and the context then picked is checked by applyContext.
          { and: [{ author: { equals: req.user.id } }, { context: { exists: false } }] },
          { context: { in: anyOf(contextIdsWith(scope, 'publish')) } },
        ],
      }
    },
    delete: async ({ req }): Promise<AccessResult> => {
      if (!req.user) return false
      const scope = await getScope(req)
      if (scope.staff) return true
      return { context: { in: anyOf(contextIdsWith(scope, 'publish')) } }
    },
  },
  versions: {
    drafts: {
      autosave: { interval: 1500 },
    },
    maxPerDoc: 30,
  },
  // One entry to a number in the Gazette (numberEntry).
  indexes: [{ fields: ['gazetteYear', 'gazetteNumber'], unique: true }],
  hooks: {
    beforeOperation: [askOfSignedArticles, noteDraftSave],
    beforeValidate: [signAsSelf, applyContext, applyDefaultByline],
    beforeChange: [enforcePublishing, keepHeldPictures, keepPressRules, stampPublishedAt, markFirstPublication, numberEntry],
    afterChange: [settlePress, announceFirstPublication, refreshWhenPublished],
    afterDelete: [refreshOnDelete],
  },
  fields: [
    {
      name: 'title',
      type: 'text',
      required: true,
    },
    {
      name: 'excerpt',
      type: 'textarea',
      admin: {
        description: 'Short summary shown in article lists and on landing pages.',
      },
    },
    {
      name: 'content',
      type: 'richText',
      editor: lexicalEditor({
        features: ({ defaultFeatures }) => [
          ...defaultFeatures,
          BlocksFeature({ blocks: contentBlocks }),
        ],
      }),
    },
    slugField('title'),
    {
      name: 'context',
      type: 'relationship',
      relationTo: 'contexts',
      required: true,
      admin: {
        position: 'sidebar',
        description: 'Where this is published, e.g. Government › Ministry of Infrastructure. It sets the design and the URL.',
      },
      filterOptions: async ({ req }) => {
        const scope = await getScope(req)
        // A writer whose firm's licence is suspended writes nowhere, and may still take their article down.
        return scope.staff || !req.user || req.context[PRESS_AT_WORK] ? true : { id: { in: anyOf(contextIdsWith(scope, 'write')) } }
      },
    },
    {
      name: 'type',
      type: 'select',
      required: true,
      options: Object.entries(TYPE_LABELS).map(([value, label]) => ({ label, value })),
      admin: {
        position: 'sidebar',
        description: 'What kind of text this is. The choices follow the context’s design.',
      },
      // Narrow the menu to the context's design (saved on the article by applyContext).
      filterOptions: ({ data, options }) =>
        isDesign(data?.design)
          ? options.filter((option) =>
              typesOf(data.design).includes((typeof option === 'string' ? option : option.value) as never),
            )
          : options,
    },
    {
      name: 'style',
      type: 'select',
      options: styleOptions('Plain: without its context’s style'),
      admin: {
        position: 'sidebar',
        description:
          'Empty: the style of its context, e.g. GirlieTown’s Cherry Blossom, on its page and wherever it is listed.',
      },
      // Plain, and the open styles of the context's design; context styles come with the context.
      filterOptions: ({ data, options }) =>
        options.filter((option) => {
          const value = typeof option === 'string' ? option : option.value
          return (
            !isStyle(value) ||
            (STYLES[value].open && isDesign(data?.design) && styleSupports(value, data.design))
          )
        }),
    },
    {
      // The context's design, kept current by applyContext; drives the type menu.
      name: 'design',
      type: 'select',
      options: Object.keys(DESIGNS),
      admin: { hidden: true },
    },
    {
      // In Azeegle News: the firm the article is by, set by keepPressRules.
      name: 'licence',
      type: 'relationship',
      relationTo: 'press-licences',
      label: 'Firm',
      access: { create: never, update: never },
      admin: { position: 'sidebar', readOnly: true, condition: (data) => isForeignDesign(data?.design) },
    },
    {
      name: 'publishedAt',
      type: 'date',
      admin: {
        position: 'sidebar',
        date: { pickerAppearance: 'dayAndTime' },
        description: 'Set automatically on first publish; can be backdated.',
      },
    },
    {
      // An entry's place in the Gazette's record: 2026/2 is No. 2 of 2026. Given by numberEntry, never written by hand.
      type: 'row',
      admin: { position: 'sidebar', condition: inTheGazette },
      fields: [
        {
          name: 'gazetteYear',
          type: 'number',
          label: 'Gazette year',
          admin: { readOnly: true, width: '50%', description: 'Given when it is first published.' },
          access: { create: never, update: never },
        },
        {
          name: 'gazetteNumber',
          type: 'number',
          label: 'Gazette No.',
          admin: { readOnly: true, width: '50%', description: 'It never changes after that.' },
          access: { create: never, update: never },
        },
      ],
    },
    {
      name: 'withdrawnOn',
      type: 'date',
      admin: {
        position: 'sidebar',
        date: { pickerAppearance: 'dayOnly' },
        condition: (data) => inTheGazette(data) && data?.type === 'decree',
        description: 'The day this decree stops being in force. It keeps its place and its number, and says so over its title.',
      },
      access: { create: canPublishHere, update: canPublishHere },
    },
    {
      // When it first went live, whatever publishedAt says; set by markFirstPublication.
      name: 'announcedAt',
      type: 'date',
      access: { create: never, update: never },
      admin: { hidden: true },
    },
    {
      name: 'author',
      type: 'relationship',
      relationTo: 'users',
      defaultValue: ({ user }) => user?.id,
      admin: { position: 'sidebar' },
      access: {
        read: canSeeAuthor,
        // Members always write as themselves.
        update: isEditorOrAdminField,
      },
    },
    {
      name: 'byline',
      type: 'relationship',
      relationTo: 'profiles',
      admin: {
        position: 'sidebar',
        description:
          'How the author is credited, e.g. "IPaaat, Co-Leader". Defaults to their first profile for this context, except in an underground paper, where an empty byline is an unsigned article. Manage profiles under Content → Profiles.',
      },
      // Also enforced on save: Payload validates the value against these options.
      filterOptions: async ({ id, data, user, req }) => {
        const scope = await getScope(req)
        const choices = bylineChoices(scope, idOf(data?.author), idOf(data?.context), !user, [{ active: { equals: true } }])
        // The byline already saved stays valid (and listed), even after its
        // profile is switched off, so old articles keep their credit.
        const saved = id
          ? await req.payload
              .findByID({ collection: 'articles', id, depth: 0, draft: true, req })
              .then((doc) => idOf(doc.byline))
              .catch(() => undefined)
          : undefined
        // Flat, as bylineChoices says: nine brackets deep at most, the menu's own two included.
        return { or: saved ? [...choices, { id: { equals: saved } }] : choices }
      },
    },
    {
      name: 'pinned',
      type: 'checkbox',
      defaultValue: false,
      admin: {
        position: 'sidebar',
        description: 'Pinned articles lead their context’s landing page ("Documents of State" in the Gazette).',
      },
      access: {
        create: canPublishHere,
        update: canPublishHere,
      },
    },
    {
      name: 'featuredImage',
      type: 'upload',
      relationTo: 'media',
      admin: { position: 'sidebar' },
      filterOptions: { mimeType: { contains: 'image' } },
    },
    {
      // Ties the paper to Azania Maps: the article shows where it happened,
      // and the town, place or event lists the coverage.
      name: 'locations',
      type: 'relationship',
      relationTo: ['towns', 'places', 'events'],
      hasMany: true,
      label: 'On Azeegle Maps',
      admin: {
        position: 'sidebar',
        description: 'Towns, places or events this article is about. They link back to it on the map.',
      },
    },
    {
      // Nations have no record of their own here, only their Towny name, so they're named as the diplomacy names them.
      name: 'nations',
      type: 'array',
      label: 'Nations',
      labels: { singular: 'Nation', plural: 'Nations' },
      maxRows: 12,
      admin: {
        position: 'sidebar',
        initCollapsed: false,
        description: 'Nations this article is about. Their pages on Azeegle Maps list it. A nation renamed in game has to be picked again.',
      },
      fields: [
        {
          name: 'name',
          type: 'text',
          required: true,
          index: true,
          admin: { components: { Field: { path: '/components/admin/WorldNameField#WorldNameField', clientProps: { of: 'nations' } } } },
        },
      ],
    },
    {
      // A town abroad has no record here either: by its name, as the Rulercraft map spells it. Azania's own are under On Azeegle Maps.
      name: 'townsAbroad',
      type: 'array',
      label: 'Towns abroad',
      labels: { singular: 'Town abroad', plural: 'Towns abroad' },
      maxRows: 12,
      admin: {
        position: 'sidebar',
        initCollapsed: false,
        description: 'Other nations’ towns this article is about. Their pages on Azeegle Maps list it. A town renamed in game has to be picked again.',
      },
      fields: [
        {
          name: 'name',
          type: 'text',
          required: true,
          index: true,
          admin: { components: { Field: { path: '/components/admin/WorldNameField#WorldNameField', clientProps: { of: 'towns' } } } },
        },
      ],
    },
    {
      // Publishing an article in Azeegle News, and taking one down (src/collections/PressSubmissions.ts).
      name: 'pressDesk',
      type: 'ui',
      admin: {
        position: 'sidebar',
        disableListColumn: true,
        condition: (data) => isForeignDesign(data?.design),
        components: { Field: '/components/admin/PressDesk#PressDesk' },
      },
    },
    {
      // "Share the draft": links that show the latest draft to anyone who has
      // one, made and revoked from the sidebar (src/collections/DraftLinks.ts).
      name: 'draftShare',
      type: 'ui',
      admin: {
        position: 'sidebar',
        disableListColumn: true,
        condition: (data, _, { user }) => !isForeignDesign(data?.design) || hasRole(user as { role?: Role | null } | null, 'editor', 'admin'),
        components: { Field: '/components/admin/DraftShare#DraftShare' },
      },
    },
  ],
}
