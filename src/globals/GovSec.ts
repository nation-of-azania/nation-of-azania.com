import type { GlobalConfig } from 'payload'

/**
 * Azeegle GovSec's report as last worked out (src/lib/govsec.ts), so that
 * reading it costs one query. As its record (src/collections/GovSecDays.ts),
 * it answers nobody over Payload's API: /govsec serves it to those cleared.
 */
export const GovSec: GlobalConfig = {
  slug: 'govsec',
  admin: { hidden: true },
  graphQL: false,
  endpoints: false,
  access: { read: () => false, update: () => false },
  fields: [
    // Report (src/govsec/report.ts).
    { name: 'report', type: 'json' },
    { name: 'madeAt', type: 'date' },
  ],
}
