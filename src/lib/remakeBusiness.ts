import { revalidatePath } from 'next/cache'

import { MAPS_PATH, placeHref } from '../maps/url'
import { PASS_PATH } from '../pass/pass'

/**
 * The register's pages, each made again on its next visit (a company's page
 * shows whom it owns and belongs to, so one change can touch several), and
 * the map's front, which lists the companies; and the pages of `places`, by
 * id, which name the company as theirs; and the pass's, whose books name it. Marking them costs nothing; only
 * those visited are made.
 */
export function remakeBusiness(places: readonly number[] = []): void {
  try {
    revalidatePath('/(frontend)/business', 'layout')
    revalidatePath(MAPS_PATH)
    revalidatePath(PASS_PATH)
    revalidatePath('/(frontend)/pass/books/[key]', 'page')
    for (const id of places) revalidatePath(placeHref(id))
  } catch {
    // Outside a request Next can refresh from (a script, the seed): the pages catch up when next made.
  }
}
