/**
 * Keeps the Rulercraft map's markers for when it loses them
 * (src/lib/knownMarkers.ts): towns' homes, capitals and outposts, and the
 * server's own places, into src/lib/known-markers.json. Refuses a file
 * that has lost them.
 *
 *   pnpm keep:markers                      from the live map
 *   pnpm keep:markers path/to/markers.json from a copy of its marker file
 */
import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

import { readMarkerFile, townsOf, type MarkerFile } from '../src/lib/dynmap'
import { markersLost, type KnownMarkers } from '../src/lib/knownMarkers'
import { serverMarkers } from '../src/lib/world'

async function main() {
  const path = process.argv[2]
  const file = path ? (JSON.parse(readFileSync(path, 'utf8')) as MarkerFile) : await readMarkerFile(0)
  if (markersLost(file) || !Object.keys(file.sets?.markers?.markers ?? {}).length) {
    console.error('That file has lost its markers: nothing kept.')
    process.exit(1)
  }
  const kept: KnownMarkers = { at: new Date(file.timestamp ?? Date.now()).toISOString(), towns: {}, places: serverMarkers(file) }
  for (const town of [...townsOf(file).values()].sort((a, b) => (a.id ?? '').localeCompare(b.id ?? ''))) {
    if (!town.id || !town.home) continue
    kept.towns[town.id] = {
      home: [town.home.x, town.home.y, town.home.z],
      ...(town.capital && town.nation ? { capitalOf: town.nation } : {}),
      ...(town.outposts.length ? { outposts: town.outposts } : {}),
    }
  }
  // A town or a place to a line, so a change reads as one.
  const lines = [
    `  "at": ${JSON.stringify(kept.at)},`,
    '  "towns": {',
    Object.entries(kept.towns).map(([id, town]) => `    ${JSON.stringify(id)}: ${JSON.stringify(town)}`).join(',\n'),
    '  },',
    '  "places": [',
    kept.places.map((place) => `    ${JSON.stringify(place)}`).join(',\n'),
    '  ]',
  ]
  writeFileSync(join(import.meta.dirname, '../src/lib/known-markers.json'), `{\n${lines.join('\n')}\n}\n`)
  console.log(`${Object.keys(kept.towns).length} towns and ${kept.places.length} places, as of ${kept.at}`)
}

await main()
