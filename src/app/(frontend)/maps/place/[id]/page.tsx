import type { Metadata } from 'next'
import { notFound } from 'next/navigation'

import { PlacePanel } from '@/components/maps/panels/PlacePanel'
import { ArticleLinks } from '@/components/maps/panels/shared'
import { spoken } from '@/maps/data'
import { PLACE_CATEGORIES } from '@/maps/registry'
import { placeHref } from '@/maps/url'
import { getBooksAt } from '@/lib/passPages'
import { findPlace, getArticlesAbout, getMapData, getPlaceReviews, getStampedAt } from '@/lib/maps'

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

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { id } = await params
  const data = await getMapData()
  const place = idOf(id) != null ? findPlace(data, idOf(id)!) : null
  if (!place) return { title: 'Not on the map' }
  const town = data.towns.find((candidate) => candidate.id === place.town)
  const description =
    place.description ??
    `${PLACE_CATEGORIES[place.category].label}${town ? ` in ${spoken(town.name)}` : ''}, at ${place.point[0]}, ${place.point[1]}.`
  return mapsMetadata({ title: place.name, description, path: placeHref(place.id), updatedAt: place.updatedAt })
}

export default async function PlacePage({ params }: Props) {
  const { id } = await params
  const data = await getMapData()
  const place = idOf(id) != null ? findPlace(data, idOf(id)!) : null
  if (!place) notFound()
  const [articles, reviews, stamped, books] = await Promise.all([getArticlesAbout('places', place.id), getPlaceReviews(data, place), getStampedAt(place), getBooksAt(place.id)])
  return <PlacePanel papers={<ArticleLinks articles={articles} emptyNote="Nothing written about it yet." />} place={place} reviews={reviews} stamped={stamped} books={books} />
}
