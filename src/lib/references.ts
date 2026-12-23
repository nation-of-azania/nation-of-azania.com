import { articleHref, contextOf } from '@/components/site/format'
import { textOf, type Node } from '@/gazette/body'
import { numberOf, shortForm } from '@/gazette/record'
import type { Article, Page } from '@/payload-types'

import { FIRST_ADDRESS, MOVED_TO } from './address'
import { fromDatabase } from './database'
import { contextHref, designOf, getSiteTree, topOf, type SiteTree } from './site'

/**
 * What a decree's paragraphs refer to, for the margin beside them: the
 * paper and the title of an article on this site, however its writer linked
 * it (picked in the editor, or its address pasted), and the host of any
 * other address with the words it is linked by.
 */

export type Reference = { href: string; source: string; title: string | null }

const SITE_HOSTS = new Set(
  [process.env.NEXT_PUBLIC_SERVER_URL, `https://${FIRST_ADDRESS}`, MOVED_TO && `https://${MOVED_TO}`].flatMap((url) => {
    try {
      return url ? [new URL(url).host] : []
    } catch {
      return []
    }
  }),
)

/** "/times/articles/some-slug" from a link to this site, in full or as a path; null for one that leads elsewhere. */
function pathOf(url: string): string | null {
  if (url.startsWith('/') && !url.startsWith('//')) return url.split(/[?#]/)[0]
  try {
    const parsed = new URL(url)
    return SITE_HOSTS.has(parsed.host) ? parsed.pathname : null
  } catch {
    return null
  }
}

const ARTICLE = /^\/[^/]+\/articles\/([^/]+)\/?$/

/** "Condoria" for condoria.vercel.app, "map.rulercraft.com" for the rest: a site hosted under someone else's name goes by its own. */
function hostName(url: string): string | null {
  try {
    const host = new URL(url).host.replace(/^www\./, '')
    const own = host.match(/^([a-z][a-z0-9]*)\.(?:vercel\.app|netlify\.app|pages\.dev|github\.io)$/)
    return own ? own[1].charAt(0).toUpperCase() + own[1].slice(1) : host
  } catch {
    return null
  }
}

/** "Declaration of dissolution" under "Condoria", for a link that reads "Condoria’s declaration of dissolution". */
const withoutOwner = (words: string, source: string): string => {
  const rest = words.toLowerCase().startsWith(source.toLowerCase()) ? words.slice(source.length).match(/^['’]s\s+(.+)$/)?.[1] : undefined
  return rest ? rest.charAt(0).toUpperCase() + rest.slice(1) : words
}

const quoted = (title: string) => `“${title}”`

function toArticle(article: Article, tree: SiteTree): Reference | null {
  const context = contextOf(article) ?? tree.byId.get(article.context as number)
  if (!context) return null
  const top = topOf(tree, context)
  const number = numberOf(article)
  return {
    href: articleHref({ slug: article.slug, context }),
    source: designOf(top) !== 'gazette' ? top.name : number ? `Azania Gazette ${shortForm(number)}` : 'Azania Gazette',
    title: quoted(article.title),
  }
}

/** The references of each group of links, in order; a group's own entry is empty when nothing in it can be named. */
export async function getReferences(groups: Node[][]): Promise<Reference[][]> {
  const slugs = new Set<string>()
  for (const link of groups.flat()) {
    const path = link.fields?.url ? pathOf(link.fields.url) : null
    const slug = path?.match(ARTICLE)?.[1]
    if (slug && link.fields?.linkType !== 'internal') slugs.add(decodeURIComponent(slug))
  }
  if (groups.every((group) => group.length === 0)) return groups.map(() => [])
  const tree = await getSiteTree()
  const articles = slugs.size
    ? await fromDatabase(async (payload) => {
        const { docs } = await payload.find({
          collection: 'articles',
          where: { and: [{ _status: { equals: 'published' } }, { slug: { in: [...slugs] } }] },
          select: { title: true, slug: true, context: true, gazetteYear: true, gazetteNumber: true },
          pagination: false,
          depth: 0,
        })
        return docs as Article[]
      }, [])
    : []

  const refer = (link: Node): Reference | null => {
    const words = textOf(link).trim()
    if (link.fields?.linkType === 'internal') {
      const doc = link.fields.doc as { relationTo?: string; value?: Article | Page | number } | undefined
      if (!doc?.value || typeof doc.value !== 'object') return null
      if (doc.relationTo === 'articles') return toArticle(doc.value as Article, tree)
      const page = doc.value as Page
      const context = typeof page.context === 'object' ? page.context : tree.byId.get(page.context)
      return context && page.slug ? { href: `${contextHref(context)}/${page.slug}`, source: page.title, title: null } : null
    }
    const url = link.fields?.url
    if (!url) return null
    const path = pathOf(url)
    if (path) {
      const slug = path.match(ARTICLE)?.[1]
      const article = slug ? articles.find((candidate) => candidate.slug === decodeURIComponent(slug)) : undefined
      return article ? toArticle(article, tree) : null
    }
    const source = hostName(url)
    // A pasted address says nothing its host doesn't.
    return source ? { href: url, source, title: words && !/^https?:/.test(words) ? withoutOwner(words, source) : null } : null
  }
  return groups.map((group) => group.flatMap((link) => refer(link) ?? []))
}
