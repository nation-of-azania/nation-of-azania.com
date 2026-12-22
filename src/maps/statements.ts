import type { Where } from 'payload'

/**
 * What may stand as the official statement on one of Azania's stances: a
 * published article of the Gazette's, since only the Government speaks for
 * Azania. Asked when a statement is attached (the settings, the diplomacy
 * route) and again whenever the stances are read, so one taken down, or
 * moved to another paper, stops being linked.
 */
export const OFFICIAL: Where = { and: [{ _status: { equals: 'published' } }, { design: { equals: 'gazette' } }] }

/** A statement as the map links it. */
export type Statement = { id: number; title: string; href: string; date: string | null }
