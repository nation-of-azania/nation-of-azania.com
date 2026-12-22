'use client'

import { Button, toast, useDocumentInfo } from '@payloadcms/ui'

/** The link an invitation is sent as, to copy, once it's saved (src/collections/Invites.ts). */
export function InviteLink() {
  const { savedDocumentData } = useDocumentInfo()
  const code = (savedDocumentData as { code?: string } | undefined)?.code
  if (!code) return <p style={{ marginBottom: 'var(--base)' }}>Save the invitation and its link appears here.</p>
  const link = `${window.location.origin}/join/${code}`
  return (
    <div className="field-type" style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 'calc(var(--base) / 2)', marginBottom: 'var(--base)' }}>
      <code style={{ overflowWrap: 'anywhere' }}>{link}</code>
      <Button
        buttonStyle="secondary"
        size="small"
        margin={false}
        onClick={() =>
          void navigator.clipboard.writeText(link).then(
            () => toast.success('Link copied.'),
            () => toast.error('Couldn’t copy it. Select the link and copy it by hand.'),
          )
        }
      >
        Copy the link
      </Button>
    </div>
  )
}
