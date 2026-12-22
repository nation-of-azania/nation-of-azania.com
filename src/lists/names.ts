import { isBedrockName } from '../maps/players'

/**
 * Players' names as a list shows them. A Bedrock player's dot is part of
 * the name, in what's shown, copied and matched (".Name" and "Name" are two
 * players on the server); it only doesn't count for where a reader looks
 * for them. Pure, checked in scripts/test-lists.ts.
 */

const undotted = (name: string) => name.replace(/^\./, '')

/** By name, whatever its case, the dot aside: ".EmperorJosh6817" stands among the E's. Of "Name" and ".Name", the undotted one first. */
export const byPlayerName = (a: string, b: string): number =>
  undotted(a).localeCompare(undotted(b), 'en', { sensitivity: 'base' }) || Number(isBedrockName(a)) - Number(isBedrockName(b))

/** Whether a name answers what's typed in "Find a player": any part of it, in any case; a dot typed first asks for Bedrock names alone. */
export const matchesPlayer = (name: string, query: string): boolean => name.toLowerCase().includes(query.trim().toLowerCase())
