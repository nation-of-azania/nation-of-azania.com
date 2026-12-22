'use client'

import { useState } from 'react'

/** "Copy the link": the address of the page, without what a share or a search left on it. */
export function CopyLink({ className }: { className?: string }) {
  const [copied, setCopied] = useState(false)

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(window.location.origin + window.location.pathname)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 2000)
    } catch {
      // No clipboard (an insecure context, or permission refused): the address bar has it.
    }
  }

  return (
    <button className={className} onClick={copy} type="button">
      <span aria-live="polite">{copied ? 'Copied' : 'Copy the link'}</span>
    </button>
  )
}
