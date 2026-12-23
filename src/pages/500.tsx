import Head from 'next/head'

import { NOTICE_LOOK, NOTICE_TITLE, PlainNotice } from '@/components/site/PlainNotice'

/**
 * What a reader is given when a page kept in the cache can't be made and
 * there is no copy of it yet: a town or a place on the map nobody has
 * opened since the last deploy, asked for in the moment the site's records
 * don't answer. Next serves one static file for all of them, with a 500, at
 * whatever address failed. It takes that file from here alone, the site's
 * one page of the Pages Router: src/app/global-error.tsx is only ever drawn
 * in the browser, and without this page the answer is Next's own, or a
 * line of bare text.
 *
 * Drawn at build and sent without any JavaScript (`unstable_runtimeJS`;
 * `maxDuration` does nothing for a static page, but the type of `config`
 * wants a field it knows).
 */
export const config = { maxDuration: 5, unstable_runtimeJS: false }

export default function ServerError() {
  return (
    <div className="pn">
      <Head>
        <title>{NOTICE_TITLE}</title>
        <style dangerouslySetInnerHTML={{ __html: NOTICE_LOOK }} />
      </Head>
      <PlainNotice />
    </div>
  )
}
