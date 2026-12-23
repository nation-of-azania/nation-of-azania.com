import Link from 'next/link'

import { companyHref, type CompanyMark } from '@/business/rules'
import type { CompanyEntry } from '@/lib/businessPages'

import { Head } from './Player'
import { Shopfront } from './Shopfront'
import { QUIET } from './ui'

/**
 * The ownership picture: who a company belongs to, up through the
 * companies that own it to the players at the top, and what it owns, down
 * through whatever those own. Read from the register the page holds
 * already. The register never lets a company own itself, but the picture
 * doesn't lean on that: a company met twice on one branch ends it, and no
 * branch goes deeper than DEPTH.
 */

const DEPTH = 8

type Node = { share: number | null } & (
  | { player: string }
  | { company: CompanyMark; closed: boolean; again: boolean; branches: Node[] }
)

const byShare = (a: Node, b: Node) => (b.share ?? 0) - (a.share ?? 0)

export function ownership(of: CompanyEntry, register: CompanyEntry[]): { up: Node[]; down: Node[]; deep: boolean } {
  const byId = new Map(register.map((company) => [company.id, company]))
  const owned = new Map<number, { company: CompanyEntry; share: number | null }[]>()
  for (const company of register) {
    for (const owner of company.owners) {
      if (owner.company) owned.set(owner.company.id, [...(owned.get(owner.company.id) ?? []), { company, share: owner.share }])
    }
  }
  const up = (company: CompanyEntry, path: ReadonlySet<number>): Node[] =>
    company.owners.map((owner): Node => {
      if (owner.player !== null) return { player: owner.player, share: owner.share }
      const holder = byId.get(owner.company.id)
      const again = path.has(owner.company.id) || path.size >= DEPTH
      return {
        company: owner.company,
        share: owner.share,
        closed: holder?.state === 'closed',
        again,
        branches: holder && !again ? up(holder, new Set(path).add(holder.id)) : [],
      }
    })
  const down = (company: CompanyEntry, path: ReadonlySet<number>): Node[] =>
    (owned.get(company.id) ?? [])
      .map(({ company: child, share }): Node => {
        const again = path.has(child.id) || path.size >= DEPTH
        return {
          company: { id: child.id, name: child.name, slug: child.slug, awning: child.awning, sign: child.sign, trade: child.trade },
          share,
          closed: child.state === 'closed',
          again,
          branches: again ? [] : down(child, new Set(path).add(child.id)),
        }
      })
      .sort(byShare)
  const start = new Set([of.id])
  const above = up(of, start)
  const below = down(of, start)
  const deeper = (nodes: Node[]): boolean => nodes.some((node) => 'company' in node && node.branches.length > 0)
  return { up: above, down: below, deep: above.some((node) => 'company' in node) || deeper(below) }
}

function Share({ share }: { share: number | null }) {
  return share === null ? null : (
    <span className="shrink-0 rounded-full bg-azeegle-glow px-2 py-0.5 text-[13px] font-bold tabular-nums">{share}%</span>
  )
}

function Branch({ node }: { node: Node }) {
  if ('player' in node) {
    return (
      <li>
        <span className="flex min-h-11 items-center gap-2.5">
          <Head name={node.player} />
          <span className="min-w-0 font-semibold [overflow-wrap:anywhere]">{node.player}</span>
          <Share share={node.share} />
        </span>
      </li>
    )
  }
  return (
    <li>
      <span className="flex min-h-11 items-center gap-2.5">
        <Shopfront awning={node.company.awning} className="h-8 w-auto shrink-0" closed={node.closed} low sign={node.company.sign} trade={node.company.trade} />
        <Link className="min-w-0 py-2 font-semibold text-azeegle-sea underline decoration-azeegle-sky decoration-2 underline-offset-4 [overflow-wrap:anywhere] hover:decoration-azeegle-sea" href={companyHref(node.company.slug)} prefetch={false}>
          {node.company.name}
        </Link>
        <Share share={node.share} />
        {node.closed ? <span className={`shrink-0 text-[13px] font-semibold ${QUIET}`}>closed</span> : null}
        {node.again ? <span className={`shrink-0 text-[13px] ${QUIET}`}>and so on</span> : null}
      </span>
      {node.branches.length ? (
        <ul>
          {node.branches.map((branch, i) => (
            <Branch key={i} node={branch} />
          ))}
        </ul>
      ) : null}
    </li>
  )
}

export function OwnershipTree({ name, nodes, label }: { name: string; nodes: Node[]; label: string }) {
  return (
    <div className="az-tree">
      <p className="flex min-h-11 items-center gap-2.5 font-azeegle text-lg font-medium">
        <span aria-hidden="true" className="h-3 w-3 shrink-0 rounded-full bg-azeegle-lamp" />
        <span className="min-w-0 [overflow-wrap:anywhere]">
          {name} <span className={`font-body text-[15px] font-normal ${QUIET}`}>{label}</span>
        </span>
      </p>
      <ul>
        {nodes.map((node, i) => (
          <Branch key={i} node={node} />
        ))}
      </ul>
    </div>
  )
}
