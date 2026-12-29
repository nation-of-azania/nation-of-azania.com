import { revalidatePath } from 'next/cache'

import { placeHref } from '../maps/url'
import { PASS_PATH } from '../pass/pass'

/** The pages that show a company's book, each made again on its next visit: the pass, the books' own, the register's, and those of `places`, by id. */
export function remakeBooks(places: readonly unknown[] = []): void {
  try {
    revalidatePath(PASS_PATH)
    revalidatePath('/(frontend)/pass/books/[key]', 'page')
    revalidatePath('/(frontend)/business/[slug]', 'page')
    const ids = places.map((place) => (typeof place === 'object' && place ? (place as { id?: unknown }).id : place))
    for (const id of new Set(ids)) if (typeof id === 'number') revalidatePath(placeHref(id))
  } catch {
    // Outside a request Next can refresh from (a script, the seed): the pages catch up when next made.
  }
}
