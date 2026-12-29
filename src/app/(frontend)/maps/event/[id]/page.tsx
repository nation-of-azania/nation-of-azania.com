import type { Metadata } from 'next'
import { notFound } from 'next/navigation'

import { EventPanel } from '@/components/maps/panels/EventPanel'
import { ArticleLinks } from '@/components/maps/panels/shared'
import { articleHref } from '@/components/site/format'
import { eventHref } from '@/maps/url'
import { fromDatabase } from '@/lib/database'
import { findEvent, getArticlesAbout, getMapData, getStampedAtEvent } from '@/lib/maps'
import type { Article } from '@/payload-types'

import { mapsMetadata } from '../../metadata'

/**
 * Cached for everyone alike, a quarter of an hour at a time (see ../layout.tsx): none
 * is built ahead, each is rendered when first asked for and kept.
 */
export const revalidate = 900
export const dynamicParams = true
export const generateStaticParams = async () => []

type Props = { params: Promise<{ id: string }> }

const idOf = (raw: string) => (/^\d{1,9}$/.test(raw) ? Number(raw) : null)

/** The article an event names as its announcement, if it's published. */
async function announcement(id: number | null): Promise<Article | null> {
  if (id == null) return null
  return fromDatabase(async (payload) => {
    const { docs } = await payload.find({
      collection: 'articles',
      where: { and: [{ id: { equals: id } }, { _status: { equals: 'published' } }] },
      limit: 1,
      depth: 1,
    })
    return docs[0] ?? null
  }, null)
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { id } = await params
  const event = idOf(id) != null ? findEvent(await getMapData(), idOf(id)!) : null
  if (!event) return { title: 'Not on the map' }
  const when = new Intl.DateTimeFormat('en-GB', {
    dateStyle: 'full',
    timeStyle: 'short',
    timeZone: 'UTC',
  }).format(new Date(event.startsAt))
  const description = `${when} UTC${event.host ? ` · ${event.host}` : ''}${event.description ? ` — ${event.description}` : ''}`
  return mapsMetadata({ title: event.title, description, path: eventHref(event.id), updatedAt: event.updatedAt })
}

export default async function EventPage({ params }: Props) {
  const { id } = await params
  const data = await getMapData()
  const event = idOf(id) != null ? findEvent(data, idOf(id)!) : null
  if (!event) notFound()
  const [article, articles, stamped] = await Promise.all([
    announcement(event.article),
    getArticlesAbout('events', event.id),
    getStampedAtEvent(event.id),
  ])
  return (
    <EventPanel
      article={article && { title: article.title, href: articleHref(article) }}
      event={event}
      stamped={stamped}
      papers={<ArticleLinks articles={articles} emptyNote="Nothing written about it yet." />}
    />
  )
}
