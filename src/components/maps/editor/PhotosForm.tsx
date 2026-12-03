'use client'

import { useState } from 'react'

import { isSite } from '@/maps/data'

import { api, saveMessageOf } from '../api'
import { useMaps } from '../context'
import { keepPhotos } from '../panels/Photos'
import type { Editor } from '../state'
import { Notice } from '../ui/chrome'
import { EditorFrame, type EditorPanelProps } from './EditorPanel'
import { Actions } from './forms'
import { PhotosField, photosReady, usePhotoDraft } from './PhotosField'

/**
 * The photos at the head of a town's page, a held site's, or the nation's
 * on the map's front, opened from the page itself (../panels/Photos.tsx).
 * The same field as a place's (./PhotosField.tsx): picked, scaled down in
 * the browser, described, ordered; sent on saving, and then set on the
 * town, or on the map's settings for the nation, in their order. The
 * server says again who may (src/access/maps.ts): for a town, whoever may
 * draw in it; for the nation, the nation rank and up.
 */
export function PhotosForm({
  editor,
  onChange,
  onClose,
}: EditorPanelProps & { editor: Extract<Editor, { kind: 'photos' }> }) {
  const { data, refresh } = useMaps()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  /** A photo wasn't sent, so nothing was saved: its row says why, and the button offers another go. */
  const [photoFailed, setPhotoFailed] = useState(false)
  const { here, setPhotos, sendPhotos } = usePhotoDraft(
    editor,
    onChange,
    (current) => current.photos,
    (current, photos) => ({ ...current, photos }),
  )
  const owner = editor.of
  const town = owner.kind === 'town' ? data.towns.find((candidate) => candidate.id === owner.id) : null
  const what = owner.kind === 'nation' ? 'the nation' : town && isSite(town) ? 'the site' : 'the town'

  const save = async () => {
    setBusy(true)
    setError(null)
    setPhotoFailed(false)
    try {
      const ids = await sendPhotos()
      if (!ids) {
        if (here.current) {
          setPhotoFailed(true)
          setBusy(false)
        }
        return
      }
      const saved = await api.savePhotos(owner, ids)
      // Shown at once, ahead of the cached page, which is asked for afresh.
      keepPhotos(owner, saved)
      onClose()
      refresh()
    } catch (caught) {
      setError(saveMessageOf(caught))
      setBusy(false)
    }
  }

  return (
    <EditorFrame
      eyebrow={`Photos of ${what}`}
      hint={`Shown to everyone at the head of ${owner.kind === 'nation' ? 'the map’s front page' : `${what}’s page`}: the first photo large, the rest in a slideshow opened from it.`}
      onClose={onClose}
      title={editor.name}
    >
      <PhotosField
        disabled={busy}
        onPhotos={setPhotos}
        optional={false}
        photos={editor.photos}
        whose={owner.kind === 'nation' ? 'The nation' : what === 'the site' ? 'A site' : 'A town'}
      />
      {error ? (
        <Notice className="mt-4" tone="warning">
          {error}
        </Notice>
      ) : null}
      <Actions
        busy={busy}
        canSave={photosReady(editor.photos)}
        failed={error != null || photoFailed}
        onClose={onClose}
        onSave={save}
      />
    </EditorFrame>
  )
}
