import NextLink from 'next/link'
import type { ComponentProps } from 'react'

import { Leaders } from './Leaders'

/** /<top>/articles, with or without its filters: what `archiveHref` makes (src/lib/site.ts, which the browser can't load). */
const ARCHIVE = /^\/[^/?]+\/articles(\?|$)/

/**
 * Next's link, as the papers use it wherever one may lead to an archive.
 * That is the one page of a paper made for each reader who asks, so it isn't
 * fetched ahead: the link waits for it, and says so (./Leaders.tsx). A link
 * to anything else is Next's own, untouched.
 */
export function Link(props: ComponentProps<typeof NextLink>) {
  if (typeof props.href !== 'string' || !ARCHIVE.test(props.href)) return <NextLink {...props} />
  const { children, className = '', ...rest } = props
  return (
    <NextLink {...rest} className={`relative ${className}`} prefetch={false}>
      {children}
      <Leaders />
    </NextLink>
  )
}
