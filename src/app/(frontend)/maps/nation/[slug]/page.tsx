import type { Metadata } from 'next'
import { notFound, redirect } from 'next/navigation'

import { AbroadOffline, GoneNationPanel, NationPanel } from '@/components/maps/panels/AbroadPanel'
import { getAbroadNation } from '@/lib/abroad'
import { getAbroadPhotos, getArticlesAboutNation, getMapData } from '@/lib/maps'
import { homeNationOf, relationWith, worldSlug } from '@/maps/abroad'
import { spoken, type Relation } from '@/maps/data'
import { abroadPhotoRow } from '@/maps/photos'
import { settlements } from '@/maps/sites'
import { MAPS_PATH, nationHref } from '@/maps/url'

import { mapsMetadata } from '../../metadata'

/**
 * Another nation: /maps/nation/<slug>, its slug from its Towny name. Cached
 * for everyone alike, a quarter of an hour at a time (see ../../layout.tsx), each
 * rendered when first asked for. Azania's own nation is the map's front.
 * Its photos are read as it renders, kept with it, and regenerated on
 * their own when they're set (../../revalidate). A nation gone from the
 * map that Azania still holds a stance toward keeps a page of its own,
 * where that stance is seen and set; any other address is not found.
 */
export const revalidate = 900
export const dynamicParams = true
export const generateStaticParams = async () => []

type Props = { params: Promise<{ slug: string }> }

/** A nation on Azania's list by its address, for when the map has no nation there. */
const goneNation = (slug: string, relations: Relation[]): Relation | null =>
  relations.find((relation) => worldSlug(relation.nation) === slug) ?? null

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params
  const data = await getMapData()
  const page = await getAbroadNation(slug, data)
  if (page?.kind !== 'nation') {
    const gone = page ? null : goneNation(slug, data.relations)
    return { title: page?.kind === 'offline' ? 'A nation' : gone ? spoken(gone.nation) : 'Not on the map' }
  }
  const { nation } = page
  const name = spoken(nation.name)
  const description = `${name} on Azeegle Maps: ${nation.towns} town${nation.towns === 1 ? '' : 's'}, ${nation.residents} resident${nation.residents === 1 ? '' : 's'}${nation.capital ? `, its capital ${spoken(nation.capital.name)}` : ''}.`
  return mapsMetadata({ title: name, description, path: nationHref(nation.slug), updatedAt: null })
}

export default async function NationPage({ params }: Props) {
  const { slug } = await params
  const data = await getMapData()
  const home = homeNationOf(data.towns)
  if (home && worldSlug(home) === slug) redirect(MAPS_PATH)
  const page = await getAbroadNation(slug, data)
  if (!page) {
    const gone = goneNation(slug, data.relations)
    if (gone) return <GoneNationPanel name={gone.nation} relation={gone} />
    notFound()
  }
  if (page.kind === 'offline') return <AbroadOffline what="nation" />
  const [photos, articles] = await Promise.all([
    getAbroadPhotos(abroadPhotoRow({ kind: 'abroad-nation', name: page.nation.name, slug: page.nation.slug })),
    getArticlesAboutNation(page.nation.name),
  ])
  return (
    <NationPanel
      articles={articles}
      capital={page.capital}
      fit={page.fit}
      members={page.members}
      nation={page.nation}
      ours={settlements(data.towns).map((town) => ({ name: town.name, slug: town.slug, home: town.home }))}
      photos={photos}
      relation={relationWith(page.nation.name, data.relations)}
    />
  )
}
