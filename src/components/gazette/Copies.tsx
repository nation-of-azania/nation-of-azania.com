'use client'

import { useEffect, useRef } from 'react'

/**
 * The copy buttons of the Gazette: one listener for every `data-copy` on
 * its pages, which are rendered on the server and stay plain markup. The
 * button says "Copied" for a moment, and so does a line only a screen
 * reader hears. Where there's no clipboard to write to, the text to copy
 * stands on the page beside the button.
 */
export function Copies() {
  const said = useRef<HTMLParagraphElement>(null)

  useEffect(() => {
    const onClick = (event: MouseEvent) => {
      const button = event.target instanceof Element ? event.target.closest<HTMLElement>('[data-copy]') : null
      const text = button?.dataset.copy
      if (!button || !text || button.dataset.done !== undefined) return
      void navigator.clipboard?.writeText(text).then(
        () => {
          const words = button.textContent
          // As wide as it was, so nothing beside it moves.
          button.style.minWidth = `${button.offsetWidth}px`
          button.textContent = 'Copied'
          button.dataset.done = ''
          if (said.current) said.current.textContent = `Copied: ${text.length > 80 ? words : text}`
          window.setTimeout(() => {
            button.textContent = words
            delete button.dataset.done
            if (said.current) said.current.textContent = ''
          }, 1800)
        },
        () => {
          // Refused: what it would have copied is on the page.
        },
      )
    }
    document.addEventListener('click', onClick)
    return () => document.removeEventListener('click', onClick)
  }, [])

  return <p className="sr-only" ref={said} role="status" />
}
