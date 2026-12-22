'use client'

import { useLayoutEffect, useRef, useSyncExternalStore } from 'react'

/**
 * Prints today's date into the element, by the reader's own clock:
 * "Tuesday 22 December 2026", the weekday short on a phone. It is also run
 * from the page itself, as text (see Today), so it uses nothing from outside.
 */
function printDate(element: Element | null) {
  if (!element) return
  const now = new Date()
  const say = (options: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat('en-GB', options).format(now)
  const weekday = say({ weekday: 'long' })
  element.innerHTML =
    '<span class="md:hidden">' + weekday.slice(0, 3) + '</span><span class="max-md:hidden">' + weekday + '</span> ' +
    say({ day: 'numeric', month: 'long', year: 'numeric' })
}

const never = () => () => {}

/** One object for good: React writes a new one's HTML back over the date. */
const BLANK = { __html: '&nbsp;' }

/**
 * Today's date over the front page. Pages are kept for a while, so the date
 * can't be the server's: it leaves the line empty (a space holds its height)
 * and a script right behind it fills it in before the page is first painted,
 * so nothing jumps and nothing is seen to change. Arriving from another page
 * there is no such script to run, and the effect does it instead.
 */
export function Today({ className }: { className?: string }) {
  const line = useRef<HTMLSpanElement>(null)
  const fromServer = useSyncExternalStore(never, () => false, () => true)
  useLayoutEffect(() => printDate(line.current), [])
  return (
    <>
      <span
        className={className}
        dangerouslySetInnerHTML={BLANK}
        ref={line}
        suppressHydrationWarning
      />
      {fromServer ? (
        <script
          dangerouslySetInnerHTML={{ __html: `(${printDate.toString()})(document.currentScript.previousElementSibling)` }}
          suppressHydrationWarning
        />
      ) : null}
    </>
  )
}
