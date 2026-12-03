'use client'

import { useEffect, useId, useRef, useState, type DragEvent } from 'react'

import { cn } from '@/blocks/components/shared'
import { PLACE_PHOTOS_MAX } from '@/maps/data'
import { bytesWords, moved, PHOTO_ALT_MAX } from '@/maps/photos'

import type { DraftPhoto } from '../state'
import { BUTTON, FIELD, LABEL, Notice } from '../ui/chrome'
import { Hint, HintMark } from '../ui/Hint'
import { Icon, type IconName } from '../ui/icons'
import { PhotoError, scalePhoto } from './scale'

/**
 * A place's photos, in its editor: a sheet of them in their order, the
 * first the lead. Each row is the photo, what it weighs, its description
 * and the three things done to it: earlier, later, off. A photo picked is
 * scaled down at once (./scale.ts) and waits in the draft; it's sent when
 * the place is saved (./forms.tsx → PlaceForm), with the description
 * written beside it by then, so nothing is in Media that the place doesn't
 * show. Picked through the browser's own file picker, which on a phone
 * offers the camera roll and the camera, or dropped onto the field.
 */

let picked = 0
const nextKey = () => `new-${Date.now().toString(36)}-${picked++}`

const photoName = (index: number) => (index === 0 ? 'the lead photo' : `photo ${index + 1}`)

/** A blob's address for as long as it's shown. */
function useBlobUrl(blob: Blob | null): string | null {
  const [made, setMade] = useState<{ blob: Blob; url: string } | null>(null)
  useEffect(() => {
    if (!blob) return
    const url = URL.createObjectURL(blob)
    // The address is the browser's to give, and only once the blob is here.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setMade({ blob, url })
    return () => URL.revokeObjectURL(url)
  }, [blob])
  return made && made.blob === blob ? made.url : null
}

function RowButton({
  icon,
  label,
  turned,
  className,
  ...props
}: {
  icon: IconName
  label: string
  /** The chevron points down as drawn; turned, up. */
  turned?: boolean
} & Omit<React.ButtonHTMLAttributes<HTMLButtonElement>, 'aria-label'>) {
  return (
    <Hint described={false} text={label}>
      <button aria-label={label} className={cn(BUTTON, 'h-8 w-8', className)} type="button" {...props}>
        <Icon className={cn('h-4 w-4', turned && 'rotate-180')} name={icon} />
      </button>
    </Hint>
  )
}

function Row({
  photo,
  index,
  count,
  disabled,
  onAlt,
  onMove,
  onRemove,
}: {
  photo: DraftPhoto
  index: number
  count: number
  disabled: boolean
  onAlt: (alt: string) => void
  onMove: (by: -1 | 1) => void
  onRemove: () => void
}) {
  const preview = useBlobUrl(photo.file?.blob ?? null)
  const [left, setLeft] = useState(false)
  const src = photo.saved ? photo.saved.thumb : preview
  const width = photo.saved?.width ?? photo.file?.width
  const height = photo.saved?.height ?? photo.file?.height
  const size = width && height ? `${width} × ${height}` : null
  // What scaling saved is said where it saved something worth saying: a phone's photo, not a small screenshot.
  const weight = photo.file
    ? `${bytesWords(photo.file.blob.size)}${photo.file.before >= photo.file.blob.size * 2 ? `, from ${bytesWords(photo.file.before)}` : ''}`
    : null
  const sending = photo.state === 'sending'
  const missing = !photo.saved && !photo.alt.trim()
  const figures = 'block font-mono text-[11px] leading-snug tracking-[0.04em] text-ink-500 tabular-nums'

  return (
    <li className="py-3" data-photo={photo.key}>
      <div className="flex items-start gap-3">
        <div className="relative aspect-[4/3] w-20 shrink-0 overflow-hidden bg-sand-200">
          {src ? (
            // eslint-disable-next-line @next/next/no-img-element -- a copy already made, or the browser's own; nothing for Next to optimise
            <img alt="" className="h-full w-full object-cover" decoding="async" src={src} />
          ) : null}
          {sending ? <span aria-hidden="true" className="az-coming absolute inset-0 opacity-70" /> : null}
        </div>
        <p className="min-w-0 flex-1">
          <span className={cn(LABEL, 'block', index === 0 && 'text-saffron-600')}>
            {index === 0 ? 'Lead photo' : `Photo ${index + 1}`}
          </span>
          {sending ? (
            <span className={figures}>Sending…</span>
          ) : (
            <>
              {size ? <span className={figures}>{size}</span> : null}
              {weight ? <span className={figures}>{weight}</span> : null}
            </>
          )}
        </p>
        <div className="flex shrink-0">
          <RowButton
            data-move="-1"
            disabled={disabled || index === 0}
            icon="chevron"
            label={`Move ${photoName(index)} earlier`}
            onClick={() => onMove(-1)}
            turned
          />
          <RowButton
            className="-ml-px"
            data-move="1"
            disabled={disabled || index === count - 1}
            icon="chevron"
            label={`Move ${photoName(index)} later`}
            onClick={() => onMove(1)}
          />
          <RowButton
            className="-ml-px"
            disabled={disabled}
            icon="close"
            label={`Take ${photoName(index)} off`}
            onClick={onRemove}
          />
        </div>
      </div>
      {photo.saved ? (
        <p className="mt-2 text-[14px] leading-snug text-ink-700">{photo.saved.alt}</p>
      ) : (
        <input
          aria-invalid={(left && missing) || undefined}
          aria-label={`Describe ${photoName(index)}`}
          aria-required="true"
          className={cn(FIELD, 'mt-2')}
          disabled={disabled}
          maxLength={PHOTO_ALT_MAX}
          onBlur={() => setLeft(true)}
          onChange={(event) => onAlt(event.target.value)}
          placeholder="Describe it: “The terrace, from the quay”"
          value={photo.alt}
        />
      )}
      {photo.state === 'failed' ? (
        <p className="mt-1.5 text-[13px] font-medium text-coral-700" role="alert">
          Not sent: {photo.error ?? 'something went wrong.'}
        </p>
      ) : null}
    </li>
  )
}

export function PhotosField({
  photos,
  onPhotos,
  disabled = false,
}: {
  photos: DraftPhoto[]
  /** A change to the photos, worked out from the draft as it stands when it lands: a photo is ready a moment after it's picked. */
  onPhotos: (update: (current: DraftPhoto[]) => DraftPhoto[]) => void
  /** While the place is being saved. */
  disabled?: boolean
}) {
  const id = useId()
  const input = useRef<HTMLInputElement>(null)
  const list = useRef<HTMLUListElement>(null)
  const [preparing, setPreparing] = useState(0)
  const [problems, setProblems] = useState<string[]>([])
  const [over, setOver] = useState(false)
  const [said, setSaid] = useState('')
  /** The button to hold after a move: the row keeps the keyboard as it goes up or down the sheet. */
  const [held, setHeld] = useState<{ key: string; by: -1 | 1 } | 'add' | null>(null)
  const adder = useRef<HTMLButtonElement>(null)

  const room = PLACE_PHOTOS_MAX - photos.length - preparing
  const undescribed = photos.some((photo) => !photo.saved && !photo.alt.trim())

  useEffect(() => {
    if (!held) return
    if (held === 'add') return adder.current?.focus()
    const row = list.current?.querySelector(`[data-photo="${held.key}"]`)
    const wanted = row?.querySelector<HTMLButtonElement>(`[data-move="${held.by}"]:not(:disabled)`)
    ;(wanted ?? row?.querySelector<HTMLButtonElement>('[data-move]:not(:disabled)'))?.focus()
  }, [held, photos])

  const add = async (files: File[]) => {
    if (disabled || files.length === 0) return
    // What plainly isn't a picture is turned away first, so it takes no photo's room.
    const pictures = files.filter((file) => !file.type || file.type.startsWith('image/'))
    const notes = files.filter((file) => !pictures.includes(file)).map((file) => `${file.name || 'A file'} isn’t a picture.`)
    const taken = pictures.slice(0, Math.max(0, room))
    if (taken.length < pictures.length) {
      const out = pictures.length - taken.length
      notes.push(`A place has ${PLACE_PHOTOS_MAX} photos at most: ${out === 1 ? 'one was' : `${out} were`} left out.`)
    }
    setProblems(notes)
    if (taken.length === 0) return
    setPreparing((count) => count + taken.length)
    let ready = 0
    // One at a time: a phone holds one large picture in memory far more easily than six.
    for (const file of taken) {
      try {
        const scaled = await scalePhoto(file)
        onPhotos((current) =>
          current.length >= PLACE_PHOTOS_MAX
            ? current
            : [...current, { key: nextKey(), saved: null, file: scaled, alt: '', state: 'idle', error: null }],
        )
        ready += 1
      } catch (caught) {
        const why = caught instanceof PhotoError ? caught.message : 'couldn’t be read.'
        notes.push(`${file.name || 'A file'} ${why}`)
        setProblems([...notes])
      } finally {
        setPreparing((count) => count - 1)
      }
    }
    if (ready) setSaid(`${ready === 1 ? 'One photo' : `${ready} photos`} added. Describe ${ready === 1 ? 'it' : 'each'} to save.`)
  }

  const move = (index: number, by: -1 | 1) => {
    const to = index + by
    const photo = photos[index]
    if (!photo || to < 0 || to >= photos.length) return
    onPhotos((current) => {
      const from = current.findIndex((candidate) => candidate.key === photo.key)
      return moved(current, from, from + by)
    })
    setHeld({ key: photo.key, by })
    setSaid(`Moved to ${to + 1} of ${photos.length}${to === 0 ? ': now the lead photo' : ''}.`)
  }

  const remove = (index: number) => {
    const photo = photos[index]
    if (!photo) return
    onPhotos((current) => current.filter((candidate) => candidate.key !== photo.key))
    setSaid(`Photo ${index + 1} taken off.`)
    // The keyboard goes to the way to add another, which is always there once one has gone.
    setHeld('add')
  }

  const dragging = (event: DragEvent) => {
    if (disabled || room <= 0 || !event.dataTransfer.types.includes('Files')) return
    event.preventDefault()
    event.dataTransfer.dropEffect = 'copy'
    setOver(true)
  }

  return (
    <div
      aria-labelledby={`${id}-label`}
      onDragLeave={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setOver(false)
      }}
      onDragOver={dragging}
      onDrop={(event) => {
        if (!over) return
        event.preventDefault()
        setOver(false)
        void add([...event.dataTransfer.files])
      }}
      role="group"
    >
      <p className={LABEL} id={`${id}-label`}>
        Photos
        <span className="ms-1.5 font-normal normal-case tracking-normal text-ink-400">
          {photos.length ? `${photos.length} of ${PLACE_PHOTOS_MAX}` : 'optional'}
        </span>
        <HintMark
          label="About photos"
          text="The first is the lead photo, shown largest. Each is scaled down in your browser, and sent when you save."
        />
      </p>
      {photos.length || preparing ? (
        <ul className="mt-1 divide-y divide-sand-300/70 border-b border-sand-300/70" ref={list}>
          {photos.map((photo, index) => (
            <Row
              count={photos.length}
              disabled={disabled}
              index={index}
              key={photo.key}
              onAlt={(alt) =>
                onPhotos((current) =>
                  current.map((candidate) => (candidate.key === photo.key ? { ...candidate, alt } : candidate)),
                )
              }
              onMove={(by) => move(index, by)}
              onRemove={() => remove(index)}
              photo={photo}
            />
          ))}
          {Array.from({ length: Math.max(0, preparing) }, (_, index) => (
            <li className="flex items-center gap-3 py-3" key={`preparing-${index}`}>
              <span aria-hidden="true" className="az-coming aspect-[4/3] w-20 shrink-0" />
              <span className="font-mono text-[11px] tracking-[0.04em] text-ink-500">Scaling down…</span>
            </li>
          ))}
        </ul>
      ) : null}
      {undescribed ? (
        <p className="mt-2 text-[13px] leading-snug text-ink-500">
          Describe each new photo before saving, for those who can’t see it.
        </p>
      ) : null}
      {problems.length ? (
        <Notice className="mt-2" tone="warning">
          {problems.map((problem) => (
            <span className="block" key={problem}>
              {problem}
            </span>
          ))}
        </Notice>
      ) : null}
      {photos.length + Math.max(0, preparing) < PLACE_PHOTOS_MAX ? (
        <div className={photos.length || preparing || problems.length ? 'mt-3' : 'mt-1.5'}>
          <input
            accept="image/*"
            aria-hidden="true"
            className="sr-only"
            multiple
            onChange={(event) => {
              const files = [...(event.target.files ?? [])]
              // Emptied, so the same file can be picked again after it's been taken off.
              event.target.value = ''
              void add(files)
            }}
            ref={input}
            tabIndex={-1}
            type="file"
          />
          <button
            className={cn(
              'flex w-full items-center justify-center gap-2 border border-dashed px-3 py-3 text-[14px] font-semibold tracking-wide text-sea-900 transition-colors focus-visible:outline-saffron-500 disabled:cursor-not-allowed disabled:opacity-50',
              over ? 'border-saffron-500 bg-saffron-100' : 'border-sand-300 bg-sand-50 hover:border-sea-700 hover:bg-sand-100',
            )}
            disabled={disabled}
            onClick={() => input.current?.click()}
            ref={adder}
            type="button"
          >
            <Icon className="h-4 w-4" name="photo" />
            {over ? 'Drop to add' : photos.length ? 'Add another' : 'Add photos'}
            {over ? null : (
              <span className="hidden font-normal tracking-normal text-ink-500 [@media(hover:hover)]:inline">
                or drop them here
              </span>
            )}
          </button>
        </div>
      ) : null}
      <p aria-live="polite" className="sr-only" role="status">
        {said}
      </p>
    </div>
  )
}
