'use client'

import { useEffect, useMemo, useRef } from 'react'

import type { PlayerFile } from '@/govsec/report'
import type { Bounds, Point } from '@/maps/geo'
import { WORLD_WIDTH } from '@/maps/source'

import { useMaps } from '../maps/context'
import { useStore } from '../maps/hooks'
import { L, OVERLAY_PADDING, useLeaflet } from '../maps/leaflet/canvas'
import { latLngIn, worldNearest, worldOf } from '../maps/leaflet/copies'
import { around } from './places'
import { useTrail, type Cursor } from './Trail'
import { timeWords } from './words'

/**
 * Lines on the map for GovSec's layer (./map.tsx): the usual routes, and
 * the trail of the player picked. Straight from place to place, on a pale
 * edge so that they're seen over any ground; dashed for what's too fast for
 * a horse.
 */

const PANE = 'az-govsec-lines'
const EDGE = '#fbf8f1'
/** The way to the stop looked at, as its pin. */
const HERE_INK = '#b86f00'

/** On a phone, how far down the map the key reaches (px): it lies across the whole of it there, over what the map looks at. */
const keyDepth = () => (window.matchMedia('(min-width: 1024px)').matches ? 0 : (document.querySelector('.gs-key')?.getBoundingClientRect().bottom ?? 0))
/** Bounds with as much again above them on a phone, where the key takes the upper half of what the sheet leaves. */
export const clearOfKey = (bounds: Bounds): Bounds => (keyDepth() ? { ...bounds, minZ: 2 * bounds.minZ - bounds.maxZ } : bounds)

export type MapLine = { key: string; from: Point; to: Point; ink: string; weight: number; dash: boolean; faint?: boolean; tip?: string; pick?: () => void }
export type MapDot = { key: string; at: Point; ink: string; size: number; faint?: boolean; pick?: () => void }

export function useLines(lines: MapLine[], dots: MapDot[]) {
  const { map, version } = useLeaflet()
  const layer = useRef<{ group: L.LayerGroup; renderer: L.Renderer } | null>(null)
  useEffect(() => {
    // Under the marks (610), over the map's own.
    if (!map.getPane(PANE)) map.createPane(PANE).style.zIndex = '605'
    const made = { group: L.layerGroup().addTo(map), renderer: L.svg({ pane: PANE, padding: OVERLAY_PADDING }) }
    layer.current = made
    return () => {
      made.group.remove()
      made.renderer.remove()
      layer.current = null
    }
  }, [map])
  useEffect(() => {
    void version
    const draw = () => {
      const { group, renderer } = layer.current!
      group.clearLayers()
      const bounds = map.getBounds().pad(OVERLAY_PADDING)
      const home = worldOf(map)
      // In each copy of the world on the page (maps/leaflet/copies.ts).
      const copies = (west: number, east: number) => {
        const worlds: number[] = []
        for (let copy = Math.ceil((bounds.getWest() - east) / WORLD_WIDTH); west + copy * WORLD_WIDTH <= bounds.getEast(); copy++) worlds.push(home + copy)
        return worlds
      }
      for (const { from, to, ink, weight, dash, faint, tip, pick } of lines)
        for (const world of copies(Math.min(from[0], to[0]), Math.max(from[0], to[0]))) {
          const ends = [latLngIn(map, from, world), latLngIn(map, to, world)]
          const opacity = faint ? 0.45 : 1
          L.polyline(ends, { renderer, interactive: false, color: EDGE, weight: weight + 3, opacity: opacity * 0.85 }).addTo(group)
          L.polyline(ends, { renderer, interactive: false, color: ink, weight, opacity, dashArray: dash ? '1 8' : undefined }).addTo(group)
          if (!pick) continue
          const touch = L.polyline(ends, { renderer, color: ink, weight: Math.max(16, weight + 8), opacity: 0, bubblingMouseEvents: false }).on('click', pick).addTo(group)
          if (tip) touch.bindTooltip(tip, { sticky: true, className: 'gs-tip' })
        }
      for (const { at, ink, size, faint, pick } of dots)
        for (const world of copies(at[0], at[0])) {
          const dot = L.circleMarker(latLngIn(map, at, world), { renderer, radius: size, color: EDGE, weight: 2, fillColor: ink, fillOpacity: faint ? 0.55 : 1, interactive: Boolean(pick), bubblingMouseEvents: false }).addTo(group)
          if (pick) dot.on('click', pick)
        }
    }
    draw()
    map.on('viewreset', draw)
    return () => {
      map.off('viewreset', draw)
    }
  }, [map, version, lines, dots])
}

/** The trail of the player picked, as far as the stop looked at (./Trail.tsx), with a pin there that says when. */
export function TrailOnMap({ player, ink, cursor }: { player: PlayerFile; ink: string; cursor: Cursor }) {
  const { map, version } = useLeaflet()
  const { look } = useMaps()
  const trail = useTrail(player)
  const chosen = useStore(cursor)
  const last = trail ? trail.stops.length - 1 : 0
  const at = Math.min(chosen ?? last, last)
  const lines = useMemo(
    () =>
      trail
        ? trail.stops.flatMap((stop, i): MapLine[] =>
            i && trail.legs[i] !== 'gap' ? [{ key: String(i), from: trail.stops[i - 1].at, to: stop.at, ink: i === at ? HERE_INK : ink, weight: i === at ? 5 : 3, dash: trail.legs[i] === 'jump', faint: i > at }] : [],
          )
        : [],
    [trail, at, ink],
  )
  const dots = useMemo(() => (trail ? trail.stops.map((stop, i): MapDot => ({ key: String(i), at: stop.at, ink, size: 5 + Math.min(4, Math.sqrt((stop.to - stop.from) / 60_000) / 3), faint: i > at, pick: () => cursor.set(i) })) : []), [trail, at, ink, cursor])
  useLines(lines, dots)

  const lookRef = useRef(look)
  useEffect(() => {
    lookRef.current = look
  })
  // All of it in view to begin with.
  useEffect(() => {
    const bounds = trail && around(trail.stops.map((stop) => stop.at))
    if (bounds) lookRef.current({ bounds: clearOfKey(bounds) })
  }, [trail])

  const pin = useRef<L.Marker | null>(null)
  useEffect(() => {
    if (!trail) return
    void version
    const stop = trail.stops[at]
    const place = () => latLngIn(map, stop.at, worldNearest(map, stop.at))
    if (!pin.current) {
      const element = document.createElement('div')
      element.className = 'gs-pin'
      pin.current = L.marker(place(), { icon: L.divIcon({ className: 'gs-mark-at', html: element, iconSize: [0, 0] }), pane: 'az-govsec', keyboard: false, interactive: false, zIndexOffset: 1000 }).addTo(map)
    }
    pin.current.setLatLng(place())
    const element = pin.current.getElement()?.firstElementChild
    if (element) element.textContent = `${timeWords(stop.from)}${stop.to > stop.from ? `–${timeWords(stop.to)}` : ''}`
  }, [map, version, trail, at])
  useEffect(
    () => () => {
      pin.current?.remove()
      pin.current = null
    },
    [map],
  )
  // Stepped to, a place off the page is gone to; the map stays as near as it was.
  useEffect(() => {
    if (chosen === null || !trail) return
    const stop = trail.stops[at]
    const spot = latLngIn(map, stop.at, worldNearest(map, stop.at))
    const { x, y } = map.latLngToContainerPoint(spot)
    const page = map.getContainer().getBoundingClientRect()
    // Under anything of the map's own (the key, a panel, a phone's sheet) is as good as off the page.
    const hidden = [y, y - 32].some((at) => !map.getContainer().contains(document.elementFromPoint(page.left + x, page.top + at)))
    if (hidden || !map.getBounds().pad(-0.05).contains(spot)) {
      const up = map.containerPointToLatLng([0, 0]).lat - map.containerPointToLatLng([0, keyDepth() / 2]).lat
      lookRef.current({ centre: [stop.at[0], stop.at[1] + up], zoom: map.getZoom() })
    }
  }, [map, trail, chosen, at])
  return null
}
