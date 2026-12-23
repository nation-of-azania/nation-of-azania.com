'use client'

import { useLinkStatus } from 'next/link'
import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'

/** How long a wait lasts before a screen reader is told of it: past the usual ones, which end with Next reading out the new page's title. */
const LONG = 2000

/**
 * What a link shows once it's followed and its page is still on the way:
 * leaders, the dots that lead from an entry in an index to its page, set
 * under the link's words and lit in passing (globals.css → `leaders`). Goes
 * inside a `relative` link that keeps to one line, and takes no room there.
 */
export function Leaders() {
  return useLinkStatus().pending ? <Waiting /> : null
}

function Waiting() {
  const [long, setLong] = useState(false)
  useEffect(() => {
    const timer = setTimeout(() => setLong(true), LONG)
    return () => clearTimeout(timer)
  }, [])
  return (
    <>
      <span aria-hidden="true" className="leaders" />
      {/* Outside the link, whose name it would change. */}
      {createPortal(
        <span className="sr-only" role="status">
          {long ? 'Still opening' : null}
        </span>,
        document.body,
      )}
    </>
  )
}
