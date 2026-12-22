'use client'

import { useState } from 'react'

/**
 * The one thing an underground paper asks of a reader. Copies the page's
 * address: the only client code in the design, and it runs only when pressed.
 */
export function PassItOn({ className }: { className?: string }) {
  const [said, setSaid] = useState('Copy the link')

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href.split(/[?#]/)[0])
      setSaid('Copied. Now give it to somebody.')
      window.setTimeout(() => setSaid('Copy the link'), 4000)
    } catch {
      // No clipboard (an insecure context, or permission refused): the address bar has it.
      setSaid('Couldn’t copy it. It’s in the address bar.')
    }
  }

  return (
    <button aria-live="polite" className={className} onClick={copy} type="button">
      {said}
    </button>
  )
}
