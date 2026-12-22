'use client'

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type PointerEvent } from 'react'
import { createPortal } from 'react-dom'

import { cn } from '@/blocks/components/shared'
import { mayPictureNation } from '@/maps/cartography'
import type { MapPhoto } from '@/maps/data'
import {
  abroadPhotoRow,
  containRect,
  isAbroadOwner,
  mayPictureAbroad,
  NO_STANDING,
  ownerKey,
  standingAbroad,
  type PhotoOwner,
} from '@/maps/photos'

import { useMapsIfAny, type MapsActions } from '../context'
import { createStore, useStore } from '../hooks'
import { savedPhoto } from '../state'
import { Hint } from '../ui/Hint'
import { Icon } from '../ui/icons'

/** How long photos just saved are shown ahead of the cached page, at most: it's regenerated at once, and back well within this. */
const KEPT_MS = 60_000

/** Photos just saved from the editor, by owner (ownerKey). */
const kept = createStore<Record<string, MapPhoto[]>>({})

/**
 * Photos just saved for a town, the nation, or a town or a nation abroad (../editor/PhotosForm.tsx),
 * shown in place of the page's own for a minute, by when the regenerated
 * page has them too: the editor closes on the photos as saved, not on the
 * ones before them.
 */
export function keepPhotos(owner: PhotoOwner, photos: MapPhoto[]): void {
  const key = ownerKey(owner)
  kept.set({ ...kept.get(), [key]: photos })
  window.setTimeout(() => {
    const now = kept.get()
    if (now[key] !== photos) return
    const rest = { ...now }
    delete rest[key]
    kept.set(rest)
  }, KEPT_MS)
}

/**
 * Whether the visitor may change these photos, by the server's rules: a
 * town's, whoever may draw in it; the nation's, the nation rank and up;
 * a town's or a nation's abroad, the world rank and staff, and its
 * residents, as the world the map holds lists them (none until it comes).
 */
function useMayChange(maps: MapsActions | null, owner: PhotoOwner | undefined): boolean {
  const abroad = owner && isAbroadOwner(owner) ? owner : null
  const names = maps?.rights.playsAs ?? null
  const towns = maps?.world?.towns
  // Where they live abroad, worked out once per world: only for a page abroad, and only for someone with a name to look for.
  const looking = abroad !== null
  const standing = useMemo(
    () => (looking && names && towns ? standingAbroad(names, towns) : NO_STANDING),
    [looking, names, towns],
  )
  if (!maps || !owner || !maps.rights.photos) return false
  if (abroad) return mayPictureAbroad(maps.rights.rank, standing, abroadPhotoRow(abroad))
  return owner.kind === 'town' ? maps.mayEdit(owner.id) : mayPictureNation(maps.rights.rank)
}

/**
 * Photos at the head of a page, as a guide's card has them: one picture,
 * the lead, edge to edge at the head of a place, a town, a held site, the
 * nation, or a town or a nation abroad, shown as it is with "See 6 photos"
 * in its corner; pressed, it
 * opens all of them as a slideshow (Lightbox). Without any there is nothing
 * here. On a wide screen it runs up under the floating search (maps.css →
 * .az-header-photo).
 *
 * A town's, the nation's, and those of a town or a nation abroad (`owner`)
 * are changed from here, by those who may: *Edit photos* in the lead's
 * bottom corner (the top is under the search), or, while there are none,
 * *Add photos* where the lead would be; either opens the photos' editor in
 * the panel. A place's are changed in its own editor, with the rest of it.
 * Photos not known yet (`undefined`: a page abroad drawn before the page
 * itself arrives) show nothing, not even the way to add some.
 *
 * They are plain images, the copies Media made on upload: the lead's from
 * the 480- or 960-pixel one as the screen asks, the original only once
 * opened. None goes through Next's optimiser, whose monthly allowance on
 * the free plan is small.
 */
export function HeaderPhotos({
  photos: given,
  name,
  owner,
  className,
}: {
  /** Undefined while they're on their way with the page. */
  photos: MapPhoto[] | undefined
  name: string
  /** Whose they are, when they're changed from the page: a town's, the nation's, or one abroad. */
  owner?: PhotoOwner
  className?: string
}) {
  const [open, setOpen] = useState(false)
  const opener = useRef<HTMLElement | null>(null)
  const close = useCallback(() => setOpen(false), [])
  const maps = useMapsIfAny()
  const saved = useStore(kept)
  const photos = (owner && saved[ownerKey(owner)]) || given
  const may = useMayChange(maps, owner)
  if (!photos) return null
  const edit = () => {
    if (maps && owner) maps.edit({ kind: 'photos', of: owner, name, photos: photos.map(savedPhoto) })
  }

  if (photos.length === 0) {
    if (!may) return null
    // Where the lead would be: the way to the first, for those who may.
    return (
      <div className={className}>
        <div className="px-4 lg:pt-4">
          <Hint text={`Photos of ${name}, for everyone: the first heads the page, and the rest open from it as a slideshow.`}>
            <button
              className="flex w-full items-center justify-center gap-2 border border-dashed border-sand-300 bg-sand-50 px-3 py-3 text-[14px] font-semibold tracking-wide text-sea-900 transition-colors hover:border-sea-700 hover:bg-sand-100 focus-visible:outline-saffron-500"
              onClick={edit}
              type="button"
            >
              <Icon className="h-4 w-4" name="photo" />
              Add photos
            </button>
          </Hint>
        </div>
      </div>
    )
  }
  const lead = photos[0]
  const count = photos.length

  return (
    <div className={cn('az-header-photo relative border-y border-sand-300 bg-sand-50', className)}>
      <button
        className="az-photo group relative block w-full cursor-zoom-in overflow-hidden bg-sand-200"
        onClick={(event) => {
          opener.current = event.currentTarget
          setOpen(true)
        }}
        style={{ aspectRatio: '16 / 9' }}
        type="button"
      >
        {/* eslint-disable-next-line @next/next/no-img-element -- the copies made on upload, as they are: Next's optimiser has a small monthly allowance */}
        <img
          alt={lead.alt}
          className="absolute inset-0 h-full w-full object-cover"
          decoding="async"
          height={lead.height ?? undefined}
          sizes="(min-width: 1024px) 26rem, 100vw"
          src={lead.card}
          srcSet={lead.thumb !== lead.card ? `${lead.thumb} 480w, ${lead.card} 960w` : undefined}
          width={lead.width ?? undefined}
        />
        {/* What pressing it does, in a corner, as a guide's card says it; the picture itself is shown as it is. */}
        <span
          aria-hidden="true"
          className="absolute bottom-3 left-3 inline-flex items-center gap-1.5 rounded-full bg-sea-950/70 px-3 py-1.5 text-[13px] font-semibold text-sand-50 shadow-[0_1px_4px_rgba(0,0,0,0.3)] backdrop-blur-sm transition-colors group-hover:bg-sea-950/85"
        >
          <Icon className="h-4 w-4" name="photo" />
          {count > 1 ? `See ${count} photos` : 'See the photo'}
        </span>
        <span className="sr-only">
          {count > 1 ? `Open the ${count} photos of ${name}` : `Open the photo of ${name} larger`}
        </span>
      </button>
      {may ? (
        // In the bottom corner "See photos" leaves free (the top runs under the floating search): the same hand as the slideshow's own buttons.
        <button
          className="az-lightbox-button absolute bottom-3 right-3 h-8 gap-1.5 px-2.5 text-[13px] font-semibold tracking-wide"
          onClick={edit}
          type="button"
        >
          <Icon className="h-3.5 w-3.5" name="pencil" />
          Edit photos<span className="sr-only"> of {name}</span>
        </button>
      ) : null}
      {open ? (
        <Lightbox name={name} onClose={close} opener={opener} photos={photos} start={0} />
      ) : null}
    </div>
  )
}

/** A smaller copy of a photo, laid under the original while that arrives: the lead's the page has shown already. */
const shownCopy = (photo: MapPhoto, index: number): string =>
  index === 0 ? photo.card : photo.thumb

/**
 * A photo opened large, over the whole map: the original, whole, on the
 * dark of the sea in either appearance, since a photo is judged best on a
 * ground that doesn't compete. The arrow keys and a swipe go through the
 * photos, Home and End to the first and last; Escape, the cross or
 * a press beside the photo closes it. While it's open the keyboard stays
 * inside it and the map behind is out of reach; closed, the keyboard is
 * back on the photo that opened it. Its description is set beneath as a
 * caption, which is what a screen reader hears as the image's name.
 */
function Lightbox({
  photos,
  start,
  name,
  onClose,
  opener,
}: {
  photos: MapPhoto[]
  start: number
  name: string
  onClose: () => void
  opener: React.RefObject<HTMLElement | null>
}) {
  const [index, setIndex] = useState(start)
  const [loaded, setLoaded] = useState<number | null>(null)
  const [drag, setDrag] = useState(0)
  const dialog = useRef<HTMLDivElement>(null)
  const stage = useRef<HTMLDivElement>(null)
  const press = useRef<{ id: number; x: number; y: number; moved: boolean } | null>(null)
  const [root, setRoot] = useState<Element | null>(null)
  const count = photos.length
  const photo = photos[Math.min(index, count - 1)]

  const go = useCallback(
    (to: number) => setIndex((current) => (to < 0 || to >= count ? current : to)),
    [count],
  )

  // Inside the map's own element, so it's set in the map's type; found once the page is the browser's.
  useLayoutEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- the element exists only in the browser
    setRoot(document.querySelector('.az-maps') ?? document.body)
  }, [])

  // The map and its panel are out of reach while a photo is open, and the keyboard goes back where it was after.
  useEffect(() => {
    if (!root) return
    const box = dialog.current
    const back = opener.current
    const others = [...root.children].filter(
      (element): element is HTMLElement =>
        element instanceof HTMLElement && element !== box && !element.inert,
    )
    for (const element of others) element.inert = true
    box?.focus()
    return () => {
      for (const element of others) element.inert = false
      // The panel may have been redrawn meanwhile (the page arriving over its preview): then there's nothing to go back to.
      if (back?.isConnected) back.focus()
    }
  }, [root, opener])

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        // Taken here, so the map's own Escape (which closes the page) waits for the next.
        event.preventDefault()
        event.stopPropagation()
        onClose()
      } else if (event.key === 'ArrowLeft') go(index - 1)
      else if (event.key === 'ArrowRight') go(index + 1)
      else if (event.key === 'Home') go(0)
      else if (event.key === 'End') go(count - 1)
      else if (event.key === 'Tab') {
        // The keyboard goes round inside: from the last button to the first, and back.
        const stops = [...(dialog.current?.querySelectorAll<HTMLElement>('button') ?? [])]
        if (stops.length === 0) return event.preventDefault()
        const at = stops.indexOf(document.activeElement as HTMLElement)
        const next = event.shiftKey
          ? at <= 0
            ? stops.length - 1
            : at - 1
          : at === stops.length - 1
            ? 0
            : at + 1
        event.preventDefault()
        stops[next].focus()
      } else return
      if (event.key !== 'Tab' && event.key !== 'Escape') event.preventDefault()
    }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  }, [index, count, go, onClose])

  /** Whether a point of the stage lies beside the photo rather than on it. */
  const beside = (event: { clientX: number; clientY: number }): boolean => {
    const frame = stage.current?.getBoundingClientRect()
    if (!frame || !photo.width || !photo.height) return false
    const rect = containRect(frame, { width: photo.width, height: photo.height })
    const x = event.clientX - frame.left
    const y = event.clientY - frame.top
    return x < rect.left || x > rect.left + rect.width || y < rect.top || y > rect.top + rect.height
  }

  const onDown = (event: PointerEvent<HTMLDivElement>) => {
    if (!event.isPrimary || (event.target as HTMLElement).closest('button')) return
    press.current = { id: event.pointerId, x: event.clientX, y: event.clientY, moved: false }
  }
  const onMove = (event: PointerEvent<HTMLDivElement>) => {
    const from = press.current
    if (!from || from.id !== event.pointerId) return
    const dx = event.clientX - from.x
    if (!from.moved && Math.abs(dx) < 8) return
    if (!from.moved) {
      from.moved = true
      event.currentTarget.setPointerCapture(event.pointerId)
    }
    // At either end there's nowhere to go: the photo gives a little, and comes back.
    const end = (dx > 0 && index === 0) || (dx < 0 && index === count - 1)
    setDrag(end ? dx / 4 : dx)
  }
  const onUp = (event: PointerEvent<HTMLDivElement>) => {
    const from = press.current
    if (!from || from.id !== event.pointerId) return
    press.current = null
    const dx = event.clientX - from.x
    setDrag(0)
    if (from.moved) {
      if (Math.abs(dx) > 48) go(index + (dx < 0 ? 1 : -1))
    } else if (event.type === 'pointerup' && beside(event)) onClose()
  }

  if (!root) return null
  const full = loaded === photo.id
  const picture = 'pointer-events-none absolute inset-0 h-full w-full select-none object-contain'

  return createPortal(
    <div
      aria-label={count > 1 ? `Photos of ${name}` : `Photo of ${name}`}
      aria-modal="true"
      className="az-lightbox fixed inset-0 z-[2000] flex flex-col outline-none"
      ref={dialog}
      role="dialog"
      tabIndex={-1}
    >
      <div className="flex h-12 shrink-0 items-center gap-3 pl-4 pr-1">
        <p className="min-w-0 flex-1 truncate font-label text-[11px] font-semibold uppercase tracking-[0.2em]">
          {name}
        </p>
        {count > 1 ? (
          <p className="shrink-0 font-mono text-[12px] tracking-[0.06em] tabular-nums">
            <span className="sr-only">Photo </span>
            {index + 1}
            <span aria-hidden="true"> / </span>
            <span className="sr-only"> of </span>
            {count}
          </p>
        ) : null}
        <button
          aria-label="Close the photos"
          className="az-lightbox-button h-10 w-10"
          onClick={onClose}
          type="button"
        >
          <Icon className="h-5 w-5" name="close" />
        </button>
      </div>
      <div
        className="relative min-h-0 flex-1 touch-pan-y overflow-hidden"
        onPointerCancel={onUp}
        onPointerDown={onDown}
        onPointerMove={onMove}
        onPointerUp={onUp}
        ref={stage}
      >
        <div
          className={cn(
            'absolute inset-0',
            drag === 0 && 'transition-transform duration-200 motion-reduce:transition-none',
          )}
          style={{ transform: `translateX(${drag}px)` }}
        >
          {/* The copy the page has shown already, at once; the original over it as it arrives. */}
          {full ? null : (
            // eslint-disable-next-line @next/next/no-img-element -- already fetched for the panel
            <img
              alt=""
              aria-hidden="true"
              className={picture}
              draggable={false}
              src={shownCopy(photo, index)}
            />
          )}
          {/* eslint-disable-next-line @next/next/no-img-element -- the original, as uploaded: Next's optimiser has a small monthly allowance */}
          <img
            alt={photo.alt}
            className={cn(picture, !full && 'opacity-0')}
            decoding="async"
            draggable={false}
            height={photo.height ?? undefined}
            key={photo.id}
            onLoad={() => setLoaded(photo.id)}
            src={photo.url}
            width={photo.width ?? undefined}
          />
        </div>
        {count > 1 ? (
          <>
            <button
              aria-label="The photo before"
              className="az-lightbox-button absolute left-2 top-1/2 h-11 w-11 -translate-y-1/2"
              aria-disabled={index === 0}
              onClick={() => go(index - 1)}
              type="button"
            >
              <Icon className="h-5 w-5" name="back" />
            </button>
            <button
              aria-label="The next photo"
              className="az-lightbox-button absolute right-2 top-1/2 h-11 w-11 -translate-y-1/2"
              aria-disabled={index === count - 1}
              onClick={() => go(index + 1)}
              type="button"
            >
              <Icon className="h-5 w-5 rotate-180" name="back" />
            </button>
          </>
        ) : null}
      </div>
      {/* The words are the image's own name already: shown here for the eye, not said twice. */}
      <p
        aria-hidden="true"
        className="mx-auto max-w-[44rem] shrink-0 px-4 pb-[max(1rem,env(safe-area-inset-bottom))] pt-3 text-center text-[14px] leading-snug"
      >
        {photo.alt}
        {photo.addedBy ? <span className="mt-0.5 block text-[13px] opacity-75">Added by {photo.addedBy}</span> : null}
      </p>
      <p aria-live="polite" className="sr-only">
        {count > 1 ? `Photo ${index + 1} of ${count}: ${photo.alt}` : null}
      </p>
    </div>,
    root,
  )
}
