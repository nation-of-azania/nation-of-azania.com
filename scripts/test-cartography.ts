/**
 * Cartography ranks (src/maps/cartography.ts): who may draw where on Azania Maps.
 *
 *   pnpm test:cartography
 */
import {
  cartographyOf,
  isStaff,
  livesAmong,
  mayDescribe,
  mayDraw,
  mayDrawIn,
  mayorTowns,
  mayPictureNation,
  ownTowns,
  playerNames,
} from '../src/maps/cartography'
import { BEDROCK_NAME, bedrockNameOf, JAVA_NAME } from '../src/fields/minecraftName'

let failed = false
function check(ok: boolean, what: string): void {
  console.log(`${ok ? 'ok  ' : 'FAIL'} — ${what}`)
  if (!ok) failed = true
}

const towns = [
  { id: 1, residents: ['Luixtiter', 'Canadaabc'] },
  { id: 2, residents: ['NoNamePlusEis'] },
  { id: 3, residents: [] },
  { id: 4, residents: ['.Luix_Mobile'] },
]

check(cartographyOf(null) === 'none' && cartographyOf({}) === 'none' && cartographyOf({ cartography: 'bogus' }) === 'none', 'no account, or no rank set: none')
check(cartographyOf({ role: 'editor' }) === 'world' && cartographyOf({ role: 'admin', cartography: 'none' }) === 'world', 'staff draw anywhere, whatever is set')
check(cartographyOf({ cartography: 'nation' }) === 'nation', 'the rank as set')

const mayor = { mayorOf: [3], minecraftName: 'luixtiter' }
check(ownTowns(mayor, towns).join() === '3', 'a mayor of no rank: their mayorship only, not the town they live in')
check(ownTowns({ ...mayor, cartography: 'town' }, towns).sort().join() === '1,3', 'the town rank adds the towns they live in, the name in any case')
check(ownTowns({ cartography: 'town' }, towns).length === 0, 'the town rank without a Minecraft name: no towns but mayorships')
{
  const both = { cartography: 'town', minecraftName: 'Luixtiter', bedrockName: '.Luix_Mobile' }
  check(ownTowns(both, towns).sort().join() === '1,4', 'someone of two names, Java and Bedrock: the towns either lives in')
  check(ownTowns({ cartography: 'town', bedrockName: '.luix_mobile' }, towns).join() === '4', 'a Bedrock name alone')
  check(ownTowns({ cartography: 'town', minecraftName: '.Luix_Mobile' }, towns).join() === '4', 'a Bedrock name kept as the Minecraft one still counts')
  check(ownTowns({ ...both, cartography: 'none' }, towns).length === 0, 'two names give no rank')
  check(playerNames(both).join() === 'Luixtiter,.Luix_Mobile' && playerNames({ minecraftName: ' .A_b ', bedrockName: '.A_b' }).join() === '.A_b', 'both names, the same one once')
  check(playerNames(null).length === 0 && playerNames({ minecraftName: ' ', bedrockName: null }).length === 0, 'no names: none')
}
check(!mayDraw('none', []) && mayDraw('none', [3]) && mayDraw('nation', []) && mayDraw('world', []), 'who may draw at all')

check(mayDrawIn('town', [1], 1) && !mayDrawIn('town', [1], 2) && !mayDrawIn('town', [1], null), 'town: their own towns only')
check(mayDrawIn('nation', [], 2) && !mayDrawIn('nation', [], null), 'nation: any of Azania’s towns, not between them or abroad')
check(mayDrawIn('world', [], null) && mayDrawIn('world', [], 2), 'world: anywhere, outside bounds included')
check(mayDrawIn('none', [3], 3) && !mayDrawIn('none', [3], 1), 'a mayor of no rank still draws in their own town')

// A town's photos are for whoever may draw in it (mayDrawIn, above); its description for its mayors and staff alone.
check(isStaff({ role: 'editor' }) && isStaff({ role: 'admin' }) && !isStaff({ role: 'resident' }) && !isStaff(null), 'staff: editors and admins')
{
  const resident = { cartography: 'town', minecraftName: 'Luixtiter' }
  const own = ownTowns(resident, towns)
  check(mayDrawIn(cartographyOf(resident), own, 1), 'a resident of the town rank sets their town’s photos')
  check(!mayDescribe(isStaff(resident), mayorTowns(resident), 1), 'but doesn’t write its description')
}
check(mayDescribe(false, mayorTowns(mayor), 3) && !mayDescribe(false, mayorTowns(mayor), 1), 'a mayor writes their own town’s description, no other')
check(mayDrawIn('nation', [], 2) && !mayDescribe(false, [], 2), 'the nation rank sets any town’s photos, and writes no description')
check(mayDescribe(isStaff({ role: 'editor' }), [], 2), 'staff write any town’s')

// The nation's own photos, at the head of the map's front: the nation rank and up.
check(
  mayPictureNation(cartographyOf({ cartography: 'nation' })) && mayPictureNation(cartographyOf({ cartography: 'world' })) && mayPictureNation(cartographyOf({ role: 'editor' })),
  'the nation’s photos: the nation and world ranks, and staff',
)
check(!mayPictureNation(cartographyOf({ cartography: 'town', mayorOf: [3] })) && !mayPictureNation(cartographyOf(null)), 'not a mayor or the town rank, nor a visitor')

// Residency, as the map lists the residents: any case, spaces about either ignored; no name lives anywhere.
check(livesAmong('luixtiter', ['Luixtiter', 'Canadaabc']) && livesAmong(' LUIXTITER ', [' Luixtiter']), 'a resident by name, in any case')
check(!livesAmong('Luix', ['Luixtiter']) && !livesAmong('Luixtiter2', ['Luixtiter']), 'the whole name, not part of it')
check(!livesAmong('', ['']) && !livesAmong(null, ['x']) && !livesAmong(undefined, []) && !livesAmong('  ', ['  ']), 'no name lives anywhere')
check(livesAmong('.Steve', ['.steve']) && !livesAmong('Steve', ['.steve']), 'a Bedrock name keeps its dot')

// A Bedrock name as it's kept (src/fields/minecraftName.ts): with its dot, whether or not it was typed.
check(bedrockNameOf(' Luix_Mobile ') === '.Luix_Mobile' && bedrockNameOf('.Luix_Mobile') === '.Luix_Mobile', 'the dot is added when it was left out')
check(bedrockNameOf('') === null && bedrockNameOf('   ') === null, 'nothing typed: no name')
check(BEDROCK_NAME.test('.Luix_Mobile') && !BEDROCK_NAME.test('.') && !BEDROCK_NAME.test('..Luix') && !BEDROCK_NAME.test('.Luix Mobile'), 'and what it may be')
check(JAVA_NAME.test('Luixtiter') && !JAVA_NAME.test('.Luix_Mobile') && !JAVA_NAME.test('Lu'), 'a Java name has no dot: a dotted one belongs under Bedrock name')

if (failed) {
  console.error('\nSome checks failed.')
  process.exit(1)
}
console.log('\nAll checks passed.')
