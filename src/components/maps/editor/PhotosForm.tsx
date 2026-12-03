'use client'

import { useState } from 'react'

import { isSite, type MapTown } from '@/maps/data'
import { isAbroadOwner, type PhotoOwner } from '@/maps/photos'
import type { WorldTown } from '@/maps/world'

import { api, saveMessageOf } from '../api'
import { useMaps } from '../context'
import { keepPhotos } from '../panels/Photos'
import type { Editor } from '../state'
import { Notice } from '../ui/chrome'
import { EditorFrame, type EditorPanelProps } from './EditorPanel'
import { Actions } from './forms'
import { PhotosField, photosReady, usePhotoDraft } from './PhotosField'

/**
 * The photos at the head of a town's page, a held site's, the nation's on
 * the map's front, or a town's or a nation's abroad, opened from the page
 * itself (../panels/Photos.tsx). The same field as a place's
 * (./PhotosField.tsx): picked, scaled down in the browser, described,
 * ordered; sent on saving, and then set on the town, on the map's
 * settings for the nation, or on the row kept for one abroad, in their
 * order. The server says again who may (src/access/maps.ts,
 * src/access/abroad.ts): for a town, whoever may draw in it; for the
 * nation, the nation rank and up; abroad, its residents, the world rank
 * and staff. Saved abroad, only that page is regenerated.
 */
export function PhotosForm({
  editor,
  onChange,
  onClose,
}: EditorPanelProps & { editor: Extract<Editor, { kind: 'photos' }> }) {
  const { data, world, refresh } = useMaps()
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
  const what = whatOf(owner, (id) => data.towns.find((town) => town.id === id), (id) => world?.byId.get(id))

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
      // Shown at once, ahead of the cached page, which is asked for afresh: abroad, that page alone.
      keepPhotos(owner, saved)
      onClose()
      refresh(isAbroadOwner(owner) ? owner : undefined)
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
        whose={what === 'the nation' ? 'The nation' : what === 'the site' ? 'A site' : 'A town'}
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

/** What the photos are of, as the editor says it: the nation, a site, or a town, at home or abroad. */
function whatOf(
  owner: PhotoOwner,
  ours: (id: number) => Pick<MapTown, 'kind'> | undefined,
  abroad: (id: string) => Pick<WorldTown, 'kind'> | undefined,
): 'the nation' | 'the site' | 'the town' {
  switch (owner.kind) {
    case 'nation':
    case 'abroad-nation':
      return 'the nation'
    case 'town': {
      const town = ours(owner.id)
      return town && isSite(town) ? 'the site' : 'the town'
    }
    case 'abroad-town': {
      const town = abroad(owner.id)
      return town && town.kind !== 'town' ? 'the site' : 'the town'
    }
  }
}
