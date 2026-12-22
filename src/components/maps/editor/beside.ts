'use client'

import { useEffect, type RefObject } from 'react'

import { useLatest } from '../hooks'
import { type L, useLeaflet } from '../leaflet/canvas'

/** How far from its spot a chip stands, and from the map's edges, in px. */
const GAP = 18
const MARGIN = 8
/** The search and the buttons over the top of a phone's map: a chip above its spot keeps clear of them. */
const HEAD = 130

/**
 * Keeps a chip beside a spot on the map: to its right, else its left, else
 * (a phone) under it, or `over` it, where a finger and a phone's sheet
 * don't hide it. Kept in place as the map moves, and hidden while it
 * zooms, since it would lag the zoom's animation.
 */
export function useBeside(ref: RefObject<HTMLElement | null>, spot: () => L.LatLng | null, over = false): void {
  const { map } = useLeaflet()
  const place = () => {
    const element = ref.current
    const at = spot()
    if (!element || !at) return
    const p = map.latLngToContainerPoint(at)
    const size = map.getSize()
    const width = element.offsetWidth
    if (p.x + GAP + width <= size.x - MARGIN) {
      element.dataset.side = 'right'
      element.style.transform = `translate(${p.x + GAP}px, ${p.y}px) translateY(-50%)`
    } else if (p.x - GAP - width >= MARGIN) {
      element.dataset.side = 'left'
      element.style.transform = `translate(${p.x - GAP - width}px, ${p.y}px) translateY(-50%)`
    } else {
      const above = over && p.y - GAP - element.offsetHeight >= HEAD
      const x = Math.min(Math.max(p.x - width / 2, MARGIN), size.x - width - MARGIN)
      element.dataset.side = above ? 'above' : 'below'
      element.style.setProperty('--az-nib', `${p.x - x}px`)
      element.style.transform = above
        ? `translate(${x}px, ${p.y - GAP}px) translateY(-100%)`
        : `translate(${x}px, ${p.y + GAP}px)`
    }
  }
  const placeRef = useLatest(place)

  useEffect(() => {
    const follow = () => placeRef.current()
    const hide = () => {
      if (ref.current) ref.current.style.visibility = 'hidden'
    }
    const show = () => {
      if (ref.current) ref.current.style.visibility = ''
      placeRef.current()
    }
    map.on('move zoom', follow)
    map.on('zoomstart', hide)
    map.on('zoomend', show)
    return () => {
      map.off('move zoom', follow)
      map.off('zoomstart', hide)
      map.off('zoomend', show)
    }
  }, [map, placeRef, ref])

  // The spot moved (dragged), another was picked, or the map was drawn afresh.
  useEffect(() => {
    place()
  })
}
