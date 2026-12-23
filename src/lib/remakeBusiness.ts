import { revalidatePath } from 'next/cache'

import { MAPS_PATH } from '../maps/url'

/**
 * The register's pages, each made again on its next visit (a company's page
 * shows whom it owns and belongs to, so one change can touch several), and
 * the map's front, which lists the companies. Marking them costs nothing;
 * only those visited are made.
 */
export function remakeBusiness(): void {
  try {
    revalidatePath('/(frontend)/business', 'layout')
    revalidatePath(MAPS_PATH)
  } catch {
    // Outside a request Next can refresh from (a script, the seed): the pages catch up when next made.
  }
}
