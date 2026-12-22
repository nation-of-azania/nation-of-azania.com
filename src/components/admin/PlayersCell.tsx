import { Link } from '@payloadcms/ui'
import type { DefaultServerCellComponentProps } from 'payload'
import { Fragment } from 'react'

import { BedrockMark } from '@/components/site/BedrockMark'
import { type CartographyAccount, playerNames } from '@/maps/cartography'
import { isBedrockName } from '@/maps/players'

/**
 * "Minecraft name" in the list of users: the names an account plays under,
 * the Java one first, on one line so that every row is as tall as the next,
 * and the Bedrock one with the phone it wears on Azania Maps. Wired up as
 * the Cell of the `players` field in src/collections/Users.ts, which keeps
 * nothing of its own: it reads the two names from the row.
 */
export function PlayersCell({ rowData, link, linkURL }: DefaultServerCellComponentProps) {
  const names = playerNames(rowData as CartographyAccount)
  const cell = names.length ? (
    names.map((name, index) => (
      <Fragment key={name}>
        {index ? <span className="players-cell__and"> · </span> : null}
        <span className="players-cell__name">
          {name}
          {isBedrockName(name) ? <BedrockMark /> : null}
        </span>
      </Fragment>
    ))
  ) : (
    <span className="players-cell__none">None</span>
  )
  // The way to the account, as in any other column someone moves to the front.
  return link ? (
    <Link href={linkURL ?? `/admin/collections/users/${rowData.id}`} prefetch={false}>
      {cell}
    </Link>
  ) : (
    <span>{cell}</span>
  )
}
