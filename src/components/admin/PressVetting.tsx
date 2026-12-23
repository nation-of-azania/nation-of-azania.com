import Link from 'next/link'
import type { UIFieldServerProps } from 'payload'

import { hasRole } from '@/access'
import { idOf, sanctionsOn, type SanctionHit } from '@/access/press'
import { playerNames } from '@/maps/cartography'
import type { PressLicence, User } from '@/payload-types'
import { hostOf, LICENCE_STATES, licenceNumber, webAddress } from '@/press/licence'

/**
 * Who is asking, at the top of a press licence (src/collections/PressLicences.ts):
 * the accounts behind the firm as the site knows them, what they asked for
 * before, and whether anyone behind it, or the nation it says it is from,
 * is on one of Azania's sanction lists. Read on the server, as the member
 * of staff looking: a firm's own people can open their licence too, and
 * for them, as for anyone who isn't an editor or an admin, there is nothing
 * here at all. Nothing on a licence not yet saved either: nobody is behind it.
 */

const dateFormatter = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })
const day = (value: string | null | undefined) => (value ? dateFormatter.format(new Date(value)) : null)

const ROLES: Record<string, string> = { guest: 'Guest', player: 'Player', resident: 'Resident', editor: 'Editor', admin: 'Admin' }

function Hits({ hits }: { hits: SanctionHit[] }) {
  if (hits.length === 0) {
    return (
      <div className="press-vetting__sanctions press-vetting__sanctions--clear">
        <p className="press-vetting__verdict">Nobody behind this firm is on a sanction list, and neither is its nation.</p>
        <p className="press-vetting__small">Checked now against every list Azania keeps, public or not, as last recorded.</p>
      </div>
    )
  }
  return (
    <div className="press-vetting__sanctions press-vetting__sanctions--hit" role="alert">
      <p className="press-vetting__verdict">On a sanction list</p>
      <ul className="press-vetting__hits">
        {hits.map((hit, index) => (
          <li key={`${hit.listId}-${hit.name}-${index}`}>
            <strong>{hit.name}</strong> is on{' '}
            <Link href={`/admin/collections/lists/${hit.listId}`} prefetch={false}>
              {hit.list}
            </Link>
            {hit.through ? `, through ${hit.through}` : null}.
          </li>
        ))}
      </ul>
      <p className="press-vetting__small">To grant the licence all the same, tick “Grant despite a sanction list” beside the decision.</p>
    </div>
  )
}

export async function PressVetting({ data, id, req }: UIFieldServerProps) {
  if (!req?.user || !hasRole(req.user, 'editor', 'admin') || id == null) return null
  const licence = data as Partial<PressLicence>
  const holder = idOf(licence.holder)
  const writers = (licence.writers ?? []).map(idOf).filter((each): each is number => each != null && each !== holder)
  const ids = [...(holder != null ? [holder] : []), ...writers]
  const site = webAddress(licence.website)
  if (ids.length === 0) return null

  let accounts: User[] = []
  let earlier: PressLicence[] = []
  let hits: SanctionHit[] | null = null
  try {
    const [{ docs: users }, { docs: licences }, found] = await Promise.all([
      req.payload.find({ collection: 'users', where: { id: { in: ids } }, pagination: false, limit: 0, depth: 0, req }),
      req.payload.find({
        collection: 'press-licences',
        where: { and: [{ id: { not_equals: id } }, { or: [{ holder: { in: ids } }, { writers: { in: ids } }] }] },
        sort: '-createdAt',
        pagination: false,
        limit: 20,
        depth: 0,
        req,
      }),
      sanctionsOn(req, ids, licence.home),
    ])
    accounts = ids.flatMap((each) => users.filter((user) => user.id === each))
    earlier = licences
    hits = found
  } catch {
    return (
      <div className="press-vetting">
        <p className="press-vetting__small">Who is asking couldn’t be read just now. Reload the page before deciding.</p>
      </div>
    )
  }

  return (
    <section aria-labelledby="press-vetting-title" className="press-vetting">
      <h3 className="press-vetting__title" id="press-vetting-title">
        Who is asking
      </h3>
      <p className="press-vetting__small">As the site knows them. Only editors and admins see this.</p>

      <Hits hits={hits ?? []} />

      <div className="press-vetting__outlet">
        <p className="press-vetting__label">Where it would publish</p>
        {licence.outlet === 'website' ? (
          site ? (
            <p>
              On its own website:{' '}
              <a href={site.href} rel="noopener noreferrer nofollow" target="_blank">
                {hostOf(site.href)} (opens in a new tab)
              </a>
              . Look at it before deciding: once licensed, the firm puts up links to it itself, and nobody looks first.
            </p>
          ) : (
            <p>On its own website, but the address it gave isn’t one readers can be sent to: {String(licence.website ?? 'none')}.</p>
          )
        ) : (
          <p>With Azeegle: its articles would stand in its nation’s branch of Azeegle News. Once licensed, the firm publishes them itself and nobody reads them first, so this is the one decision.</p>
        )}
      </div>

      <ul className="press-vetting__accounts">
        {accounts.map((account) => {
          const names = playerNames(account)
          const before = earlier.filter(
            (each) => idOf(each.holder) === account.id || (each.writers ?? []).some((writer) => idOf(writer) === account.id),
          )
          return (
            <li className="press-vetting__account" key={account.id}>
              <p className="press-vetting__who">
                <Link href={`/admin/collections/users/${account.id}`} prefetch={false}>
                  {account.username ?? account.name}
                </Link>
                <span className="press-vetting__part">{account.id === holder ? 'Holds the licence' : 'Also writes'}</span>
              </p>
              <dl className="press-vetting__facts">
                <div>
                  <dt>Display name</dt>
                  <dd>{account.name || 'None'}</dd>
                </div>
                <div>
                  <dt>Plays as</dt>
                  <dd>{names.length ? names.join(', ') : 'No player on the account'}</dd>
                </div>
                <div>
                  <dt>Player proved</dt>
                  <dd>{account.walkedAt
                      ? `By walking in the game, ${day(account.walkedAt)}`
                      : account.invite && names.length
                        ? 'By an admin, who vouched for the name'
                        : 'Not by walking; a name here was typed in'}</dd>
                </div>
                <div>
                  <dt>Role</dt>
                  <dd>{ROLES[account.role ?? 'resident'] ?? account.role}</dd>
                </div>
                <div>
                  <dt>Account made</dt>
                  <dd>{day(account.createdAt)}</dd>
                </div>
                <div>
                  <dt>Earlier licences</dt>
                  <dd>
                    {before.length === 0
                      ? 'None'
                      : before.map((each, index) => (
                          <span key={each.id}>
                            {index ? '; ' : null}
                            <Link href={`/admin/collections/press-licences/${each.id}`} prefetch={false}>
                              {each.name}
                            </Link>{' '}
                            ({[licenceNumber(each) && `No. ${licenceNumber(each)}`, LICENCE_STATES[each.state].split(':')[0].toLowerCase(), day(each.createdAt)]
                              .filter(Boolean)
                              .join(', ')}
                            )
                          </span>
                        ))}
                  </dd>
                </div>
              </dl>
            </li>
          )
        })}
      </ul>
    </section>
  )
}
