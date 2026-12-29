'use client'

import { useEffect, useMemo, useState } from 'react'

import { cn } from '@/blocks/components/shared'
import { roadLength, roadPoints, type MapPlace } from '@/maps/data'
import { samplePath, type RoadShape } from '@/maps/geo'
import { townOf, withinGrounds } from '@/maps/homes'
import { PlaceIcon } from '@/maps/icons'
import { distanceAlong, HAS_LANES, lanesInUse } from '@/maps/lanes'
import { clampWidth, WIDTH, withWidestAs, type WidthSpot } from '@/maps/waters'
import type { Stretch } from '@/maps/works'
import { AREA_COLOURS, GROUP_COLOURS, type AreaColour } from '@/maps/palette'
import {
  PLACE_CATEGORIES,
  PLACE_GROUPS,
  ROAD_KINDS,
  ROAD_SHAPES,
  type PlaceCategory,
  type PlaceGroup,
  type RoadKind,
} from '@/maps/registry'
import { fromLocalInput } from '@/maps/time'

import { GROUND } from '@/maps/palette'

import { api, saveMessageOf } from '../api'
import { COLLECTIONS, type Feature, type FeatureKind } from '../changes'
import { useMaps } from '../context'
import { markingWorks, waresOf, type Editor } from '../state'
import { BUTTON, FIELD, Field, Notice, TextButton } from '../ui/chrome'
import { Hint, HintMark } from '../ui/Hint'
import { Icon } from '../ui/icons'
import { calledIt, RemoveButton } from '../ui/Removing'
import { EditorFrame, UndoRedo, type EditorPanelProps } from './EditorPanel'
import { LanesEditor } from './LanesEditor'
import { PhotosField, photosReady, usePhotoDraft } from './PhotosField'
import { asksWares, CompanyField, WaresField } from './ShopFields'
import { FEW_POINTS } from './points'
import { builtOf, meetingsOf, otherRoads, townOfDraft, widthsOf, withBuiltAs, withKeptJunctions, withWidthsAs } from './road'
import { WorksEditor } from './WorksEditor'

/** The handle as the map draws it, for the how-to: a point, a "+" between two, a picked one. */
function HandleGlyph({ kind }: { kind: 'point' | 'plus' | 'picked' }) {
  const colour = GROUND.saffron
  const picked = kind === 'picked'
  return (
    <svg aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0" viewBox="0 0 16 16">
      {picked ? <circle cx={8} cy={8} fill="none" r={7} stroke={colour} strokeOpacity={0.4} /> : null}
      <circle
        cx={8}
        cy={8}
        fill={picked ? colour : GROUND.whitewash}
        r={kind === 'plus' ? 4 : 5}
        stroke={picked ? GROUND.whitewash : colour}
        strokeWidth={1.8}
      />
      {kind === 'plus' ? (
        <path d="M6 8h4M8 6v4" fill="none" stroke={colour} strokeLinecap="round" strokeWidth={1.4} />
      ) : null}
    </svg>
  )
}

/** A crossing's mark as the map draws it (Tools.tsx → CrossingGlyph), for the how-to: a junction, or a bridge. */
function CrossingGlyph({ joined }: { joined: boolean }) {
  const colour = GROUND.saffron
  return (
    <svg aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0" viewBox="0 0 16 16">
      <circle cx={8} cy={8} fill={GROUND.whitewash} r={7.25} stroke={colour} strokeWidth={1} />
      <path d="M8 2v12" fill="none" stroke={GROUND.inkSoft} strokeLinecap="round" strokeWidth={1.8} />
      <path
        d={joined ? 'M2 8h12' : 'M2 8h3.5a2.5 2.5 0 0 1 5 0H14'}
        fill="none"
        stroke={colour}
        strokeLinecap="round"
        strokeWidth={1.8}
      />
      {joined ? <circle cx={8} cy={8} fill={colour} r={2.4} stroke={GROUND.whitewash} strokeWidth={0.8} /> : null}
    </svg>
  )
}

/** A lane end's mark as the map draws it (Tools.tsx → LaneEndMark): the lane through the disc as a band, the road ending on it from the centre out. */
function LaneEndGlyph() {
  return (
    <svg aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0" viewBox="0 0 16 16">
      <circle cx={8} cy={8} fill={GROUND.whitewash} r={7.25} stroke={GROUND.saffron} strokeWidth={1} />
      <path d="M8 1.5v13" fill="none" stroke={GROUND.inkSoft} strokeOpacity={0.3} strokeWidth={4} />
      <path d="M8 8h6" fill="none" stroke={GROUND.saffron} strokeLinecap="round" strokeWidth={1.8} />
    </svg>
  )
}

/**
 * The line grammar, a hint wherever a line is edited, with the marks as
 * they're drawn: how to move a point, add one on the line, and get at the
 * rest; for a road, what the mark at a crossing with another road means.
 * On the mark beside the notice that says the course is edited on the
 * map, so whoever opens a road has it a hover away and the panel keeps
 * its room for the form.
 */
export function LineHowTo({ curved, what, noun = what }: { curved?: boolean; what: 'road' | 'outline'; noun?: string }) {
  return (
    <HintMark
      label="How the points are edited"
      text={
        <ul className="space-y-1.5">
          <li className="flex gap-2">
            <HandleGlyph kind="point" />
            <span>
              <strong>Drag</strong> a point to move it.
            </span>
          </li>
          <li className="flex gap-2">
            <HandleGlyph kind="plus" />
            <span>
              <strong>Press the {noun}</strong> itself{curved ? ', on the bend,' : ''} or a <strong>+</strong> to add a point right there;
              drag it into place.
            </span>
          </li>
          <li className="flex gap-2">
            <HandleGlyph kind="picked" />
            <span>
              <strong>Click</strong> a point for more: remove it{curved ? ', make it a sharp corner' : ''}
              {what === 'road' ? ', carry on from an end' : ''}. Twice, or <kbd>Delete</kbd>, removes it. <kbd>⌘Z</kbd> / <kbd>Ctrl+Z</kbd>{' '}
              undoes.
            </span>
          </li>
          {what === 'road' ? (
            <>
              <li className="flex gap-2">
                <span className="flex shrink-0 gap-0.5">
                  <CrossingGlyph joined />
                  <CrossingGlyph joined={false} />
                </span>
                <span>
                  Where it crosses another road, a <strong>junction</strong> joins them. <strong>Tap</strong> the mark for a bridge
                  instead, and back.
                </span>
              </li>
              <li className="flex gap-2">
                <LaneEndGlyph />
                <span>
                  An end put on another road’s <strong>lane</strong> joins that lane: a slip road off the outer lane, a turn into
                  the far one.
                </span>
              </li>
            </>
          ) : null}
        </ul>
      }
    />
  )
}

/** A category, chosen by its icon: the groups as rows, each pin as a button. */
export function CategoryPicker({
  value,
  onChange,
}: {
  value: PlaceCategory
  onChange: (category: PlaceCategory) => void
}) {
  const groups = Object.keys(PLACE_GROUPS) as PlaceGroup[]
  return (
    <div className="space-y-2" role="radiogroup" aria-label="Category">
      {groups.map((group) => (
        <div key={group}>
          <p className="text-[10px] uppercase tracking-[0.16em] text-ink-400">
            {PLACE_GROUPS[group]}
          </p>
          <div className="mt-1 flex flex-wrap gap-1">
            {(
              Object.entries(PLACE_CATEGORIES) as [
                PlaceCategory,
                { label: string; group: PlaceGroup },
              ][]
            )
              .filter(([, category]) => category.group === group)
              .map(([key, category]) => (
                <Hint described={false} key={key} text={category.label}>
                  <button
                    aria-checked={value === key}
                    aria-label={category.label}
                    className={cn(
                      'flex h-11 w-11 items-center justify-center rounded-full border-2 lg:h-9 lg:w-9 transition-transform focus-visible:outline-saffron-500',
                      value === key
                        ? 'scale-110 border-saffron-500 shadow-[0_0_0_2px_#fbf8f1_inset]'
                        : 'border-transparent hover:scale-105',
                    )}
                    onClick={() => onChange(key)}
                    role="radio"
                    style={{ background: GROUP_COLOURS[group] }}
                    type="button"
                  >
                    <PlaceIcon category={key} className="h-5 w-5 text-sand-50" />
                  </button>
                </Hint>
              ))}
          </div>
        </div>
      ))}
    </div>
  )
}

export const Actions = ({
  busy,
  onSave,
  onClose,
  removing,
  canSave,
  failed,
}: {
  busy: boolean
  onSave: () => void
  onClose: () => void
  /** For something already on the map: the way to take it off (ui/Removing.tsx). */
  removing?: { name: string; remove: () => Promise<void> } | null
  canSave: boolean
  
/** The last save failed: the draft is still here, and the button says so. */
  failed?: boolean
}) => (
  <div className="mt-5 flex flex-wrap items-center gap-2">
    <TextButton className="min-h-11 sm:min-h-10" disabled={busy || !canSave} onClick={onSave} tone="primary">
      {busy ? 'Saving…' : failed ? 'Try again' : 'Save'}
    </TextButton>
    <TextButton className="min-h-11 sm:min-h-10" onClick={onClose}>Cancel</TextButton>
    {removing && !busy ? <RemoveButton className="ml-auto" name={removing.name} onRemove={removing.remove} /> : null}
  </div>
)

/**
 * Whether it's still being built: one tick. On the map a place under
 * construction is its pin in outline, a road the stretches that are done
 * (src/maps/works.ts), until the tick is taken off again.
 */
export function BuildingField({ value, onChange }: { value: boolean; onChange: (value: boolean) => void }) {
  return (
    <label className="flex min-h-11 cursor-pointer select-none items-center gap-2.5 border border-sand-300 bg-sand-50 px-3 text-[14px] text-ink-900 transition-colors hover:border-sea-700 has-[:checked]:border-dashed has-[:checked]:border-ink-500 has-[:checked]:font-semibold has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-1 has-[:focus-visible]:outline-saffron-500">
      <input checked={value} className="h-4 w-4 accent-sea-800 focus-visible:outline-none" onChange={(event) => onChange(event.target.checked)} type="checkbox" />
      Under construction
    </label>
  )
}

/** What's drawn reaches past where the drawer may draw: said as they draw it, ahead of the server's own check. */
const RightsNote = ({ ok }: { ok: boolean }) => {
  const { homes, rights } = useMaps()
  if (ok) return null
  const only = !rights.nation && !rights.towns.length && homes.length === 1 ? `${homes[0].name}’s claims` : 'your town’s claims'
  return (
    <Notice className="mt-3" tone="warning">
      That reaches outside {only}. Move it back inside the gold on the map to save it.
    </Notice>
  )
}

/** The way to take off the map what's being edited, for those who may. */
function useRemoving(kind: FeatureKind, id: number | null) {
  const { data, over, remove } = useMaps()
  const item = (data[COLLECTIONS[kind]] as Feature[]).find((candidate) => candidate.id === id)
  return item && over(item as MapPlace).remove ? { name: calledIt(kind, item), remove: () => remove(kind, item.id) } : null
}

/**
 * The colour a place's area is drawn in on the map: its category's, or one
 * of a few that stand out on any ground (palette.ts → AREA_COLOURS), for a
 * building that doesn't show in its category's colour where it stands.
 */
function AreaColours({
  value,
  category,
  onChange,
}: {
  value: AreaColour | null
  /** The category's own colour, the first choice. */
  category: string
  onChange: (value: AreaColour | null) => void
}) {
  const choices: { value: AreaColour | null; label: string; ink: string }[] = [
    { value: null, label: 'The category’s colour', ink: category },
    ...(Object.entries(AREA_COLOURS) as [AreaColour, (typeof AREA_COLOURS)[AreaColour]][]).map(([key, { label, ink }]) => ({
      value: key,
      label,
      ink,
    })),
  ]
  return (
    <div className="mt-3">
      <p className="text-[12px] font-semibold uppercase tracking-[0.16em] text-ink-500" id="area-colour">
        Area colour
      </p>
      <div aria-labelledby="area-colour" className="mt-1.5 flex flex-wrap gap-1.5" role="radiogroup">
        {choices.map((choice) => {
          const on = value === choice.value
          return (
            <button
              aria-checked={on}
              aria-label={choice.label}
              className={cn(
                'relative h-7 w-7 border border-ink-900/25 focus-visible:outline-saffron-500',
                on && 'ring-2 ring-saffron-500 ring-offset-2 ring-offset-sand-50',
              )}
              key={choice.value ?? 'category'}
              onClick={() => onChange(choice.value)}
              role="radio"
              style={{ background: choice.ink }}
              title={choice.label}
              type="button"
            >
              {choice.value === null ? (
                // The category's own: marked as the automatic choice.
                <span aria-hidden="true" className="absolute inset-0 flex items-center justify-center text-[11px] font-bold text-sand-50">
                  A
                </span>
              ) : null}
            </button>
          )
        })}
      </div>
    </div>
  )
}

export function PlaceForm({
  editor,
  onChange,
  onClose,
  onSaved,
}: EditorPanelProps & { editor: Extract<Editor, { kind: 'place' }> }) {
  const { data, rights, grounds } = useMaps()
  const removing = useRemoving('place', editor.id)
  const { draft } = editor
  const owned = data.places.some((place) => place.id === editor.id && place.companyOwns)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  /** A photo wasn't sent, so nothing was saved: its row says why, and the button offers another go. */
  const [photoFailed, setPhotoFailed] = useState(false)
  const ok = withinGrounds([...(draft.point ? [draft.point] : []), ...draft.outline], grounds)
  const canSave = Boolean(
    draft.point &&
    draft.name.trim() &&
    ok &&
    (draft.outline.length === 0 || draft.outline.length >= 3) &&
    photosReady(draft.photos),
  )

  // The photos not yet in Media are sent first (usePhotoDraft); then the place is saved with them all, in their order.
  const { latest, here, setPhotos, sendPhotos } = usePhotoDraft(
    editor,
    onChange,
    (current) => current.draft.photos,
    (current, photos) => ({ ...current, draft: { ...current.draft, photos } }),
  )

  const save = async () => {
    if (!draft.point) return
    setBusy(true)
    setError(null)
    setPhotoFailed(false)
    try {
      const photos = await sendPhotos()
      if (!photos) {
        if (here.current) {
          setPhotoFailed(true)
          setBusy(false)
        }
        return
      }
      const now = latest.current.draft
      const point = now.point ?? draft.point
      const y = now.y.trim() === '' ? null : Number(now.y)
      const place = await api.savePlace(editor.id, {
        name: now.name.trim(),
        category: now.category,
        description: now.description.trim(),
        point: { x: point[0], z: point[1], y: Number.isFinite(y) ? y : null },
        outline: now.outline.length >= 3 ? now.outline : null,
        areaColour: now.outline.length >= 3 ? now.areaColour : null,
        hours: now.hours.trim() || null,
        wares: waresOf(now.wares),
        company: now.company,
        underConstruction: now.underConstruction,
        // Someone whose photos may not go on the map leaves them as they are.
        ...(rights.photos ? { photos } : {}),
      })
      onSaved('place', place)
    } catch (caught) {
      setError(saveMessageOf(caught))
      setBusy(false)
    }
  }

  const traced = !editor.tracing && !editor.placing && draft.outline.length >= 3
  const hint = editor.placing
    ? (
        <>
          Press the map where the pin should stand.
          <span className="mt-1 block text-[13px] text-ink-500 pointer-coarse:hidden">At the keyboard: focus the map, move it with the arrows, and press Space.</span>
        </>
      )
    : editor.tracing
      ? 'Click around the building to trace it. Click the first point again, or press Enter, to close the outline.'
      : draft.point
        ? traced
          ? 'Drag the pin to move it; the outline is edited on the map.'
          : 'Drag the pin to move it. An outline is optional: trace one for a building.'
        : ''
  const picked = editor.vertex != null ? draft.outline[editor.vertex] : null

  return (
    <EditorFrame
      eyebrow={editor.id ? 'Edit the place' : 'Add a place'}
      onClose={onClose}
      title={draft.name.trim() || 'A new place'}
      tools={<UndoRedo />}
    >
      {hint ? (
        <Notice>
          {hint}
          {traced ? <LineHowTo what="outline" /> : null}
        </Notice>
      ) : null}
      <div className="mt-3 flex flex-wrap gap-2">
        <TextButton
          className="px-2.5 py-1.5"
          onClick={() => onChange({ ...editor, placing: true, tracing: false, vertex: null })}
          aria-pressed={editor.placing}
        >
          <Icon className="h-3.5 w-3.5" name="crosshair" />{' '}
          {draft.point ? 'Move the pin' : 'Drop the pin'}
        </TextButton>
        {draft.point ? (
          <TextButton
            className="px-2.5 py-1.5"
            onClick={() =>
              onChange({ ...editor, tracing: !editor.tracing, placing: false, vertex: null })
            }
            aria-pressed={editor.tracing}
          >
            <Icon className="h-3.5 w-3.5" name="area" />{' '}
            {editor.tracing
              ? 'Done tracing'
              : draft.outline.length
                ? 'Continue the outline'
                : 'Trace an outline'}
          </TextButton>
        ) : null}
        {draft.outline.length ? (
          <TextButton
            className="px-2.5 py-1.5"
            onClick={() =>
              onChange({
                ...editor,
                tracing: false,
                vertex: null,
                draft: { ...draft, outline: [] },
              })
            }
          >
            Clear outline
          </TextButton>
        ) : null}
      </div>
      {draft.outline.length >= 3 ? (
        <AreaColours
          category={GROUP_COLOURS[PLACE_CATEGORIES[draft.category].group]}
          onChange={(areaColour) => onChange({ ...editor, draft: { ...draft, areaColour } })}
          value={draft.areaColour}
        />
      ) : null}
      {draft.point ? (
        <p className="mt-2 font-mono text-[11px] tracking-[0.06em] text-ink-500 tabular-nums">
          X {draft.point[0]} · Z {draft.point[1]}
          {draft.outline.length ? ` · outline of ${draft.outline.length} points` : ''}
          {picked && editor.vertex != null
            ? ` · point ${editor.vertex + 1} at X ${picked[0]} Z ${picked[1]}`
            : ''}
        </p>
      ) : null}
      <RightsNote ok={ok} />
      <div className="mt-4 space-y-4">
        <Field label="Name">
          <input
            className={FIELD}
            maxLength={80}
            onChange={(event) =>
              onChange({ ...editor, draft: { ...draft, name: event.target.value } })
            }
            value={draft.name}
          />
        </Field>
        <Field label="Category" note={PLACE_CATEGORIES[draft.category].label}>
          <CategoryPicker
            onChange={(category) => onChange({ ...editor, draft: { ...draft, category } })}
            value={draft.category}
          />
        </Field>
        <Field label="Description" note="optional">
          <textarea
            className={cn(FIELD, 'min-h-24')}
            maxLength={600}
            onChange={(event) =>
              onChange({ ...editor, draft: { ...draft, description: event.target.value } })
            }
            placeholder="A line or two: what it is, what to see."
            value={draft.description}
          />
        </Field>
        <BuildingField onChange={(underConstruction) => onChange({ ...editor, draft: { ...draft, underConstruction } })} value={draft.underConstruction} />
        <Field hint="Shown on the place’s page. In your own words, as short as you like." label={draft.underConstruction ? 'Open, once it’s done' : 'Open'} note="optional">
          <input
            className={FIELD}
            maxLength={120}
            onChange={(event) => onChange({ ...editor, draft: { ...draft, hours: event.target.value } })}
            placeholder="Most evenings"
            value={draft.hours}
          />
        </Field>
        {/* The company first: choosing one can bring the wares' field in, below it. */}
        <CompanyField onChange={(company) => onChange({ ...editor, draft: { ...draft, company } })} owned={owned} value={draft.company} />
        {asksWares(draft.category, draft.company, draft.wares) ? (
          <WaresField onChange={(wares) => onChange({ ...editor, draft: { ...draft, wares } })} rows={draft.wares} />
        ) : null}
        <Field hint="For a place underground or in the sky, as F3 shows it." label="Height (Y)" note="optional">
          <input
            className={cn(FIELD, 'w-32')}
            inputMode="numeric"
            onChange={(event) =>
              onChange({ ...editor, draft: { ...draft, y: event.target.value } })
            }
            value={draft.y}
          />
        </Field>
        {rights.photos ? (
          <PhotosField disabled={busy} onPhotos={setPhotos} photos={draft.photos} />
        ) : (
          <p className="flex items-start gap-2 text-[14px] leading-snug text-ink-500">
            <Icon className="mt-0.5 h-4 w-4 shrink-0" name="photo" />
            To add photos, ask an admin to allow it for your account.
          </p>
        )}
      </div>
      {error ? (
        <Notice className="mt-4" tone="warning">
          {error}
        </Notice>
      ) : null}
      <Actions
        busy={busy}
        canSave={canSave}
        failed={error != null || photoFailed}
        onClose={onClose}
        removing={removing}
        onSave={save}
      />
    </EditorFrame>
  )
}

export function RoadForm({
  editor,
  onChange,
  onClose,
  onSaved,
}: EditorPanelProps & { editor: Extract<Editor, { kind: 'road' }> }) {
  const { data, grounds } = useMaps()
  const removing = useRemoving('road', editor.id)
  const { draft } = editor
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  // Judged along the course, as the server does: a bend can't swing outside the claims.
  const ok = withinGrounds(samplePath(roadPoints(draft)), grounds)
  const canSave = draft.line.length >= 2 && ok
  const length = Math.round(roadLength(draft))
  const curved = draft.shape === 'curved'
  const picked = editor.vertex != null ? draft.line[editor.vertex] : null
  // Where it meets the other roads, as the map marks them; the junctions kept go into the line on save.
  const { roads } = data
  const meetings = useMemo(
    () => meetingsOf(draft, editor.id, otherRoads(roads, editor.id), editor.junctions),
    [draft, editor.id, editor.junctions, roads],
  )
  const junctions = meetings.filter((meeting) => meeting.joined).length
  const bridges = meetings.length - junctions
  const setShape = (shape: RoadShape) =>
    onChange({ ...editor, draft: { ...draft, shape, corners: shape === 'curved' ? draft.corners : [] } })
  // A railway or a waterway has no lanes: the class changed to one, they go.
  const setKind = (kind: RoadKind) => onChange({ ...editor, draft: { ...draft, kind, lanes: HAS_LANES.has(kind) ? draft.lanes : null } })
  const hasLanes = HAS_LANES.has(draft.kind)
  // What the road's own town builds already, by example, worked out again only as the course leaves or enters a town.
  const { towns } = data
  const town = useMemo(() => townOfDraft(draft, editor.id, roads, towns), [draft, editor.id, roads, towns])
  const examples = useMemo(() => lanesInUse(roads.filter((road) => road.town === town && road.id !== editor.id)), [roads, town, editor.id])
  // Under construction: what's done of it as the line stands now, and whether that's what is being marked (the map shows its grips then).
  const built = useMemo(() => builtOf(draft), [draft])
  const widths = useMemo(() => (draft.kind === 'canal' ? widthsOf(draft) : null), [draft])
  const marking = markingWorks(editor)
  const noun = draft.kind === 'canal' ? 'river' : draft.kind === 'rail' ? 'railway' : 'road'
  const course = useMemo(() => roadPoints(draft), [draft])
  const setBuilt = (stretches: Stretch[] | null, gesture?: number) => onChange({ ...editor, draft: withBuiltAs(draft, stretches) }, gesture)
  // A new one starts with nothing done, and goes straight to marking once there's a road to mark; ticked off, it's finished.
  const setBuilding = (on: boolean) =>
    onChange({ ...editor, vertex: null, course: on && (editor.drawing || draft.line.length < 2) ? true : undefined, draft: withBuiltAs(draft, on ? [] : null) })
  const building = <BuildingField onChange={setBuilding} value={built != null} />

  const save = async () => {
    setBusy(true)
    setError(null)
    try {
      const kept = withKeptJunctions(draft, meetings)
      const road = await api.saveRoad(editor.id, {
        name: draft.name.trim() || undefined,
        kind: draft.kind,
        line: kept.line,
        shape: draft.shape,
        corners: draft.shape === 'curved' ? kept.corners : [],
        lanes: hasLanes ? draft.lanes : null,
        built: builtOf({ ...draft, line: kept.line, corners: kept.corners }),
        openEnded: draft.built != null && draft.openEnded,
        widths: draft.kind === 'canal' ? widthsOf({ ...draft, line: kept.line, corners: kept.corners }) : null,
      })
      onSaved('road', road)
    } catch (caught) {
      setError(saveMessageOf(caught))
      setBusy(false)
    }
  }

  return (
    <EditorFrame
      eyebrow={draft.kind === 'canal' ? (editor.id ? 'Edit the waterway' : 'Draw a waterway') : editor.id ? 'Edit the road' : 'Draw a road'}
      onClose={onClose}
      title={draft.name.trim() || 'A new road'}
      tools={<UndoRedo />}
    >
      {/* Under construction, the editor has two jobs, and opens on the everyday one. */}
      {built && draft.line.length >= 2 ? (
        <div aria-label="What to change" className="mb-4 flex" role="group">
          {(
            [
              ['What’s done', false],
              ['Course and name', true],
            ] as const
          ).map(([label, onCourse], index) => (
            <button
              aria-pressed={marking !== onCourse}
              className={cn(BUTTON, 'min-h-11 flex-1 px-2 text-[11px] font-semibold uppercase tracking-[0.1em] lg:min-h-9', index > 0 && '-ml-px')}
              key={label}
              onClick={() => onChange({ ...editor, course: onCourse, drawing: onCourse ? editor.drawing : false, vertex: null })}
              type="button"
            >
              {label}
            </button>
          ))}
        </div>
      ) : null}
      {marking && built ? (
        <>
          <WorksEditor
            built={built}
            course={course}
            kind={draft.kind}
            length={roadLength(draft)}
            onChange={setBuilt}
            onOpenEnded={(openEnded) => onChange({ ...editor, draft: { ...draft, openEnded } })}
            openEnded={draft.openEnded}
          />
          <RightsNote ok={ok} />
          <div className="mt-4">{building}</div>
        </>
      ) : (
        <>
          {editor.drawing ? (
            <Notice>
              Click along the {noun}, point by point{curved ? '; the bends follow' : ''}. Double-click,
              or press Enter, to finish. Backspace takes the last point back.
            </Notice>
          ) : (
            <Notice>
              The course is edited on the map.
              {draft.line.length > FEW_POINTS ? ' It has many points: zoom in to see each one.' : null}
              <LineHowTo curved={curved} noun={noun} what="road" />
            </Notice>
          )}
          <div className="mt-3 flex flex-wrap gap-2">
            <TextButton
              className="px-2.5 py-1.5"
              onClick={() => onChange({ ...editor, drawing: !editor.drawing, vertex: null })}
              aria-pressed={editor.drawing}
            >
              <Icon className="h-3.5 w-3.5" name={editor.drawing ? 'check' : 'pen'} />{' '}
              {editor.drawing ? 'Finish drawing' : 'Continue drawing'}
            </TextButton>
            {draft.line.length ? (
              <TextButton
                className="px-2.5 py-1.5"
                onClick={() =>
                  onChange({
                    ...editor,
                    drawing: true,
                    vertex: null,
                    draft: { ...draft, line: [], corners: [] },
                  })
                }
              >
                Start over
              </TextButton>
            ) : null}
          </div>
          <p className="mt-2 font-mono text-[11px] tracking-[0.06em] text-ink-500 tabular-nums">
            {draft.line.length} point{draft.line.length === 1 ? '' : 's'}
            {curved && draft.corners.length
              ? ` · ${draft.corners.length} sharp corner${draft.corners.length === 1 ? '' : 's'}`
              : ''}{' '}
            · {length.toLocaleString('en-GB')} blocks
            {junctions ? ` · ${junctions} junction${junctions === 1 ? '' : 's'}` : ''}
            {bridges ? ` · ${bridges} bridge${bridges === 1 ? '' : 's'}` : ''}
            {picked && editor.vertex != null
              ? ` · point ${editor.vertex + 1} at X ${picked[0]} Z ${picked[1]}`
              : ''}
          </p>
          <RightsNote ok={ok} />
          <div className="mt-4 space-y-4">
            <Field
              hint={
                <>
                  Straight from point to point, the everyday choice; or curved, the bends flowing smoothly through the points. Where a curved road should
                  turn sharply, as at a junction, click the point and choose <strong>Sharp corner</strong> (or alt-click it): it’s drawn square.
                </>
              }
              label="Shape"
            >
              <div className="flex" role="group" aria-label="Shape">
                {(Object.keys(ROAD_SHAPES) as RoadShape[]).map((shape, index) => (
                  <Hint described={false} key={shape} text={ROAD_SHAPES[shape].label}>
                    <button
                      aria-pressed={draft.shape === shape}
                      className={cn(
                        BUTTON,
                        'h-9 flex-1 px-2 text-[11px] font-semibold uppercase tracking-[0.1em]',
                        index > 0 && '-ml-px',
                      )}
                      onClick={() => setShape(shape)}
                      type="button"
                    >
                      {shape}
                    </button>
                  </Hint>
                ))}
              </div>
            </Field>
            <Field label="Name" note="optional">
              <input
                className={FIELD}
                maxLength={80}
                onChange={(event) =>
                  onChange({ ...editor, draft: { ...draft, name: event.target.value } })
                }
                value={draft.name}
              />
            </Field>
            <Field label="Class">
              <select className={FIELD} onChange={(event) => setKind(event.target.value as RoadKind)} value={draft.kind}>
                {(Object.keys(ROAD_KINDS) as RoadKind[]).map((kind) => (
                  <option key={kind} value={kind}>
                    {ROAD_KINDS[kind].label}
                  </option>
                ))}
              </select>
            </Field>
            {/* A river or a canal as wide as it is: one figure for all of it, then a bank dragged on the map where it opens out or draws in. */}
            {draft.kind === 'canal' ? (
              <Field
                hint={
                  widths
                    ? 'Bank to bank. To make it wider or narrower in one place, drag a bank on the map.'
                    : 'Bank to bank. With none it’s drawn as a stream.'
                }
                label={widths && widths.length > 1 ? 'Width at its widest' : 'Width'}
                note="blocks, optional"
              >
                <input
                  className={cn(FIELD, 'w-32')}
                  inputMode="numeric"
                  max={WIDTH.max}
                  min={WIDTH.min}
                  onChange={(event) => {
                    const blocks = Number(event.target.value)
                    const spots = !event.target.value.trim() || !(blocks >= WIDTH.min) ? null : widths ? withWidestAs(widths, blocks) : [[0, clampWidth(blocks)] as WidthSpot]
                    onChange({ ...editor, draft: withWidthsAs(draft, spots) })
                  }}
                  type="number"
                  value={widths ? Math.max(...widths.map(([, wide]) => wide)) : ''}
                />
              </Field>
            ) : null}
            {/* Shaped on the map, and back to one width: outside the field, whose label would press it. */}
            {draft.kind === 'canal' && widths && widths.length > 1 ? (
              <TextButton className="-mt-2 self-start" onClick={() => onChange({ ...editor, draft: withWidthsAs(draft, [[0, Math.max(...widths.map(([, wide]) => wide))]]) })}>
                The same width all along
              </TextButton>
            ) : null}
            {building}
            {hasLanes ? (
              <LanesEditor
                examples={examples}
                kind={draft.kind}
                lanes={draft.lanes}
                length={length}
                onChange={(lanes, how) => onChange({ ...editor, section: how?.section ?? editor.section, draft: { ...draft, lanes } }, how?.gesture)}
                onSection={(section) => onChange({ ...editor, section })}
                pickedAt={picked ? distanceAlong(roadPoints(draft), picked) : null}
                section={editor.section ?? 0}
              />
            ) : null}
          </div>
        </>
      )}
      {error ? (
        <Notice className="mt-4" tone="warning">
          {error}
        </Notice>
      ) : null}
      <Actions
        busy={busy}
        canSave={canSave}
        failed={error != null}
        onClose={onClose}
        removing={removing}
        onSave={save}
      />
    </EditorFrame>
  )
}

/** Articles, found by title as the writer types, to link one to an event. */
function ArticlePicker({
  value,
  onChange,
}: {
  value: { id: number; title: string } | null
  onChange: (article: { id: number; title: string } | null) => void
}) {
  const [query, setQuery] = useState('')
  const [found, setFound] = useState<{ query: string; docs: { id: number; title: string }[] }>({
    query: '',
    docs: [],
  })
  const wanted = query.trim()
  useEffect(() => {
    if (wanted.length < 2) return
    let cancelled = false
    const handle = window.setTimeout(() => {
      api
        .articles(wanted)
        .then((docs) => !cancelled && setFound({ query: wanted, docs }))
        .catch(() => !cancelled && setFound({ query: wanted, docs: [] }))
    }, 250)
    return () => {
      cancelled = true
      window.clearTimeout(handle)
    }
  }, [wanted])
  // Only answers to the question as it stands.
  const results = found.query === wanted ? found.docs : []
  if (value) {
    return (
      <p className="flex items-center gap-2 border border-sand-300 bg-sand-100/60 px-3 py-2 text-sm">
        <Icon className="h-4 w-4 shrink-0 text-sea-700" name="article" />
        <span className="min-w-0 flex-1 truncate">{value.title}</span>
        <button
          aria-label="Unlink the article"
          className="text-ink-500 hover:text-ink-900"
          onClick={() => onChange(null)}
          type="button"
        >
          <Icon className="h-4 w-4" name="close" />
        </button>
      </p>
    )
  }
  return (
    <div>
      <input
        className={FIELD}
        onChange={(event) => setQuery(event.target.value)}
        placeholder="Search published articles by title"
        value={query}
      />
      {results.length ? (
        <ul className="mt-1 border border-sand-300 bg-sand-50">
          {results.map((article) => (
            <li key={article.id}>
              <button
                className="block w-full truncate px-3 py-1.5 text-left text-sm hover:bg-sand-100"
                onClick={() => onChange(article)}
                type="button"
              >
                {article.title}
              </button>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  )
}

export function EventForm({
  editor,
  onChange,
  onClose,
  onSaved,
}: EditorPanelProps & { editor: Extract<Editor, { kind: 'event' }> }) {
  const { data, world, mayAdd, mayEdit, grounds } = useMaps()
  const removing = useRemoving('event', editor.id)
  const { draft } = editor
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const place =
    draft.place != null ? data.places.find((candidate) => candidate.id === draft.place) : null
  const point = place?.point ?? draft.point
  const ok = point ? withinGrounds([point], grounds) : true
  const startsAt = fromLocalInput(draft.startsAt)
  const endsAt = fromLocalInput(draft.endsAt)
  const endsBeforeStart = Boolean(startsAt && endsAt && endsAt < startsAt)
  const canSave = Boolean(draft.title.trim() && startsAt && point && ok && !endsBeforeStart)

  // The places the person may hold an event at.
  const places = data.places.flatMap((candidate) => {
    const town = townOf(candidate, data, world)
    return candidate.id === draft.place || mayEdit(candidate.town) || (town && mayAdd(town)) ? [{ ...candidate, where: town?.name ?? 'Between towns' }] : []
  })

  const save = async () => {
    if (!startsAt || !point) return
    setBusy(true)
    setError(null)
    try {
      const event = await api.saveEvent(editor.id, {
        title: draft.title.trim(),
        description: draft.description.trim(),
        startsAt,
        endsAt,
        host: draft.host.trim(),
        place: draft.place,
        point: draft.place == null ? { x: point[0], z: point[1] } : undefined,
        article: draft.article?.id ?? (editor.id ? null : undefined),
      })
      onSaved('event', event)
    } catch (caught) {
      setError(saveMessageOf(caught))
      setBusy(false)
    }
  }

  return (
    <EditorFrame
      eyebrow={editor.id ? 'Edit the event' : 'Add an event'}
      onClose={onClose}
      title={draft.title.trim() || 'A new event'}
    >
      {editor.picking ? <Notice>Press the map where it’s held.</Notice> : null}
      <div className="space-y-4">
        <Field label="Title">
          <input
            className={FIELD}
            maxLength={100}
            onChange={(event) =>
              onChange({ ...editor, draft: { ...draft, title: event.target.value } })
            }
            value={draft.title}
          />
        </Field>
        <Field label="Where">
          <select
            className={FIELD}
            onChange={(event) => {
              const id = event.target.value ? Number(event.target.value) : null
              onChange({
                ...editor,
                picking: false,
                draft: { ...draft, place: id, point: id == null ? draft.point : null },
              })
            }}
            value={draft.place ?? ''}
          >
            <option value="">A point on the map</option>
            {places.map((candidate) => (
              <option key={candidate.id} value={candidate.id}>
                {candidate.name} · {candidate.where}
              </option>
            ))}
          </select>
          {draft.place == null ? (
            <div className="mt-2 flex flex-wrap items-center gap-2">
              <TextButton
                aria-pressed={editor.picking}
                className="px-2.5 py-1.5"
                onClick={() => onChange({ ...editor, picking: !editor.picking })}
              >
                <Icon className="h-3.5 w-3.5" name="crosshair" />{' '}
                {draft.point ? 'Pick again' : 'Pick on the map'}
              </TextButton>
              {draft.point ? (
                <span className="font-mono text-[11px] tracking-[0.06em] text-ink-500 tabular-nums">
                  X {draft.point[0]} · Z {draft.point[1]} · drag the handle to adjust
                </span>
              ) : null}
            </div>
          ) : null}
        </Field>
        <RightsNote ok={ok} />
        <div className="grid grid-cols-2 gap-3">
          <Field hint="In your own time zone; readers see the time in theirs." label="Starts">
            <input
              className={FIELD}
              onChange={(event) =>
                onChange({ ...editor, draft: { ...draft, startsAt: event.target.value } })
              }
              type="datetime-local"
              value={draft.startsAt}
            />
          </Field>
          <Field
            error={endsBeforeStart ? 'Ends after it starts.' : null}
            label="Ends"
            note="optional"
          >
            <input
              className={FIELD}
              onChange={(event) =>
                onChange({ ...editor, draft: { ...draft, endsAt: event.target.value } })
              }
              type="datetime-local"
              value={draft.endsAt}
            />
          </Field>
        </div>
        <Field label="Host" note="optional">
          <input
            className={FIELD}
            maxLength={80}
            onChange={(event) =>
              onChange({ ...editor, draft: { ...draft, host: event.target.value } })
            }
            placeholder="Who’s holding it, as readers should see it"
            value={draft.host}
          />
        </Field>
        <Field label="Description" note="optional">
          <textarea
            className={cn(FIELD, 'min-h-24')}
            maxLength={1000}
            onChange={(event) =>
              onChange({ ...editor, draft: { ...draft, description: event.target.value } })
            }
            value={draft.description}
          />
        </Field>
        <Field hint="The article announcing the event, which its page then links to." label="Article" note="optional">
          <ArticlePicker
            onChange={(article) => onChange({ ...editor, draft: { ...draft, article } })}
            value={draft.article}
          />
        </Field>
      </div>
      {error ? (
        <Notice className="mt-4" tone="warning">
          {error}
        </Notice>
      ) : null}
      <Actions
        busy={busy}
        canSave={canSave}
        failed={error != null}
        onClose={onClose}
        removing={removing}
        onSave={save}
      />
    </EditorFrame>
  )
}

/**
 * A place's owner's few words about it, or those of whoever keeps the
 * company that owns it: its name, what it is, when it's open. Where it
 * stands, its kind and its photos are for whoever added it and the town's
 * mayor, so this is a small form of its own and nothing is drawn.
 */
export function WordsForm({ editor, onChange, onClose, onSaved }: EditorPanelProps & { editor: Extract<Editor, { kind: 'words' }> }) {
  const { data } = useMaps()
  const place = data.places.find((candidate) => candidate.id === editor.id)
  const category = place?.category
  const owned = place?.companyOwns === true
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const save = async () => {
    setBusy(true)
    setError(null)
    try {
      onSaved(
        'place',
        await api.savePlaceWords(editor.id, {
          name: editor.name.trim(),
          description: editor.description.trim(),
          hours: editor.hours.trim() || null,
          wares: waresOf(editor.wares),
          company: editor.company,
          underConstruction: editor.underConstruction,
        }),
      )
    } catch (caught) {
      setError(saveMessageOf(caught))
      setBusy(false)
    }
  }
  return (
    <EditorFrame eyebrow={owned ? 'Your company’s place' : 'Your place'} onClose={onClose} title={editor.name.trim() || 'No name yet'}>
      <div className="space-y-4">
        <Field label="Name">
          <input className={FIELD} maxLength={80} onChange={(event) => onChange({ ...editor, name: event.target.value })} value={editor.name} />
        </Field>
        <Field label="Description" note="optional">
          <textarea
            className={cn(FIELD, 'min-h-24')}
            maxLength={600}
            onChange={(event) => onChange({ ...editor, description: event.target.value })}
            placeholder="A line or two: what it is, what to see."
            value={editor.description}
          />
        </Field>
        <BuildingField onChange={(underConstruction) => onChange({ ...editor, underConstruction })} value={editor.underConstruction} />
        <Field label={editor.underConstruction ? 'Open, once it’s done' : 'Open'} note="optional">
          <input
            className={FIELD}
            maxLength={120}
            onChange={(event) => onChange({ ...editor, hours: event.target.value })}
            placeholder="Most evenings"
            value={editor.hours}
          />
        </Field>
        <CompanyField onChange={(company) => onChange({ ...editor, company })} owned={owned} value={editor.company} />
        {asksWares(category, editor.company, editor.wares) ? <WaresField onChange={(wares) => onChange({ ...editor, wares })} rows={editor.wares} /> : null}
      </div>
      <p className="mt-4 text-[13px] leading-snug text-ink-500">To move it, or change what kind of place it is, ask the town’s mayor.</p>
      {error ? (
        <Notice className="mt-4" tone="warning">
          {error}
        </Notice>
      ) : null}
      <Actions busy={busy} canSave={Boolean(editor.name.trim())} failed={error != null} onClose={onClose} onSave={save} />
    </EditorFrame>
  )
}
