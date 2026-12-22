import type { CollectionConfig } from 'payload'

/**
 * Azeegle GovSec's record, one row per day (UTC), written by the watch
 * (src/lib/govsec.ts): where players were seen, by the chunk, kept a month,
 * then only how often each was seen; and every town as the day's first full
 * reading had it. Nobody reads it over Payload's API, admins included: what
 * GovSec makes of it is served by /govsec to those cleared
 * (src/access/govsec.ts).
 */
export const GovSecDays: CollectionConfig = {
  slug: 'govsec-days',
  admin: { hidden: true },
  graphQL: false,
  endpoints: false,
  access: { read: () => false, create: () => false, update: () => false, delete: () => false },
  fields: [
    { name: 'day', type: 'text', required: true, unique: true },
    // A bit for each five-minute slot read, base64 (src/maps/slots.ts).
    { name: 'read', type: 'text' },
    // DaySightings (src/govsec/record.ts); null once let go.
    { name: 'sightings', type: 'json' },
    // { [name]: readings }, once the positions are let go.
    { name: 'counts', type: 'json' },
    // DayTowns (src/govsec/report.ts).
    { name: 'towns', type: 'json' },
  ],
  timestamps: false,
}
