import type { Metadata } from 'next'
import { notFound, redirect } from 'next/navigation'

import { AbroadOffline, NationPanel } from '@/components/maps/panels/AbroadPanel'
import { getAbroadNation } from '@/lib/abroad'
import { getAbroadPhotos, getMapData } from '@/lib/maps'
import { homeNationOf, relationWith, worldSlug } from '@/maps/abroad'
import { spoken } from '@/maps/data'
import { abroadPhotoRow } from '@/maps/photos'
import { settlements } from '@/maps/sites'
import { MAPS_PATH, nationHref } from '@/maps/url'

import { mapsMetadata } from '../../metadata'

/**
 * Another nation: /maps/nation/<slug>, its slug from its Towny name. Cached
 * for everyone alike, a quarter of an hour at a time (see ../../layout.tsx), each
 * rendered when first asked for. Azania's own nation is the map's front.
 * Its photos are read as it renders, kept with it, and regenerated on
 * their own when they're set (../../revalidate).
 */
export const revalidate = 900
export const dynamicParams = true
export const generateStaticParams = async () => []

type Props = { params: Promise<{ slug: string }> }

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params
  const page = await getAbroadNation(slug, await getMapData())
  if (page?.kind !== 'nation') return { title: page?.kind === 'offline' ? 'A nation' : 'Not on the map' }
  const { nation } = page
  const name = spoken(nation.name)
  const description = `${name} on Azania Maps: ${nation.towns} town${nation.towns === 1 ? '' : 's'}, ${nation.residents} resident${nation.residents === 1 ? '' : 's'}${nation.capital ? `, its capital ${spoken(nation.capital.name)}` : ''}.`
  return mapsMetadata({ title: name, description, path: nationHref(nation.slug), updatedAt: null })
}

export default async function NationPage({ params }: Props) {
  const { slug } = await params
  const data = await getMapData()
  const home = homeNationOf(data.towns)
  if (home && worldSlug(home) === slug) redirect(MAPS_PATH)
  const page = await getAbroadNation(slug, data)
  if (!page) notFound()
  if (page.kind === 'offline') return <AbroadOffline what="nation" />
  const photos = await getAbroadPhotos(abroadPhotoRow({ kind: 'abroad-nation', name: page.nation.name, slug: page.nation.slug }))
  return (
    <NationPanel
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
