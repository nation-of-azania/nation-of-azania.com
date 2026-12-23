'use client'

import { NOTICE_LOOK, NOTICE_TITLE, PlainNotice } from '@/components/site/PlainNotice'

/**
 * The page of last resort, drawn in the browser when a root layout fails or
 * an error page does: in the Registry, for one, whose layout reads the
 * site's records before anything else. It covers the site and the Registry
 * alike, so it can count on neither's stylesheet and imports none of its
 * own, which would be loaded with both. Its JavaScript comes with every
 * page, so it's kept small.
 */
export default function GlobalError() {
  return (
    <html lang="en">
      <head>
        <title>{NOTICE_TITLE}</title>
        <meta content="width=device-width, initial-scale=1" name="viewport" />
        <style dangerouslySetInnerHTML={{ __html: NOTICE_LOOK }} />
      </head>
      <body className="pn">
        <PlainNotice />
      </body>
    </html>
  )
}
