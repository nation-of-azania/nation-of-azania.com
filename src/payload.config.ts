import path from 'path'
import { fileURLToPath } from 'url'
import { buildConfig } from 'payload'
import { postgresAdapter } from '@payloadcms/db-postgres'
import { sqliteAdapter } from '@payloadcms/db-sqlite'
import { lexicalEditor } from '@payloadcms/richtext-lexical'
import { vercelBlobStorage } from '@payloadcms/storage-vercel-blob'
import sharp from 'sharp'

import { guardClearance } from './access/govsecSort'
import { Articles } from './collections/Articles'
import { CompanyBooks, HeldBooks } from './collections/Books'
import { Companies, CompanyTies } from './collections/Companies'
import { Contexts } from './collections/Contexts'
import { DraftLinks } from './collections/DraftLinks'
import { Invites } from './collections/Invites'
import { ListChanges } from './collections/ListChanges'
import { Lists } from './collections/Lists'
import { Media } from './collections/Media'
import { NewsLinks } from './collections/NewsLinks'
import { Pages } from './collections/Pages'
import { PressLicences } from './collections/PressLicences'
import { PressSubmissions } from './collections/PressSubmissions'
import { Profiles } from './collections/Profiles'
import { Users } from './collections/Users'
import { Stamps } from './collections/Stamps'
import { Walks } from './collections/Walks'
import { Events } from './collections/maps/Events'
import { MapViews } from './collections/maps/MapViews'
import { Places } from './collections/maps/Places'
import { Reviews } from './collections/maps/Reviews'
import { Roads } from './collections/maps/Roads'
import { TownCensus } from './collections/maps/TownCensus'
import { Battles } from './collections/maps/Battles'
import { GovSecDays } from './collections/GovSecDays'
import { PresenceDays } from './collections/maps/PresenceDays'
import { Towns } from './collections/maps/Towns'
import { AbroadPhotos } from './collections/maps/AbroadPhotos'
import { AzaniaMaps } from './globals/AzaniaMaps'
import { Discord } from './globals/Discord'
import { GovSec } from './globals/GovSec'
import { MapSnapshot } from './globals/MapSnapshot'

const filename = fileURLToPath(import.meta.url)
const dirname = path.dirname(filename)

if (process.env.NODE_ENV === 'production' && !process.env.PAYLOAD_SECRET) {
  throw new Error('PAYLOAD_SECRET must be set in production.')
}

/**
 * Database adapter, selected via DATABASE_ADAPTER:
 *  - "sqlite" (default): file-based local dev database. Schema is pushed
 *    automatically in dev — no migrations needed.
 *  - "postgres": production database (Neon). Migrations in src/migrations are
 *    applied by the production build — see the README for the SQLite→Postgres
 *    caveat.
 */
const db =
  process.env.DATABASE_ADAPTER === 'postgres'
    ? postgresAdapter({
        pool: {
          connectionString: process.env.DATABASE_URL || '',
        },
        migrationDir: path.resolve(dirname, 'migrations'),
        // Never dev-push schema into Postgres. Push marks the database as
        // dev-managed, after which `payload migrate` offers only a
        // drop-and-replay ("data loss will occur"). Postgres schema changes
        // go through migration files: pnpm migrate:create → commit → push main.
        push: false,
      })
    : sqliteAdapter({
        client: {
          url: process.env.DATABASE_URL || 'file:./azania.db',
        },
        // Wait for a lock instead of failing at once: `next build` reads in several processes while the map's
        // layout writes its towns, and a read refused then was prerendered as a missing page.
        busyTimeout: 5000,
      })

export default buildConfig({
  // NO email adapter is configured — deliberately. Payload falls back to its
  // consoleEmailAdapter: password-reset and other emails are written to the
  // server console and NEVER sent. Accounts are username-only and carry no
  // email address. If you ever add a real adapter, re-enable email on the
  // Users collection with addresses on a domain the nation owns.
  admin: {
    user: Users.slug,
    importMap: {
      baseDir: path.resolve(dirname),
    },
    // Nothing of Payload shows to people: titles, link previews, favicon and
    // the logo and icon are the Registry's own.
    meta: {
      titleSuffix: '· Azania Registry',
      description: 'The Registry of the Nation of Azania, where its publications are written.',
      icons: [{ rel: 'icon', type: 'image/x-icon', url: '/favicon.ico' }],
      defaultOGImageType: 'off',
      openGraph: {
        siteName: 'Azania',
        title: 'Azania Registry',
        description: 'The Registry of the Nation of Azania, where its publications are written.',
      },
    },
    components: {
      graphics: {
        Logo: '/components/admin/RegistryGraphics#RegistryLogo',
        Icon: '/components/admin/RegistryGraphics#RegistryIcon',
      },
      // Who waits to be confirmed, and what waits in the foreign press; nothing for anyone else.
      beforeDashboard: ['/components/admin/PlayersWaiting#PlayersWaiting', '/components/admin/PressWaiting#PressWaiting'],
      afterLogin: ['/components/admin/RegistryGraphics#LoginHelp'],
      views: {
        // People without admin access go to their account page, decided from
        // the database on each request (never from a possibly stale session).
        unauthorized: { Component: '/components/admin/RedirectToAccount#RedirectToAccount' },
      },
    },
    avatar: 'default',
  },
  collections: [
    Articles,
    Contexts,
    Pages,
    Profiles,
    Media,
    PressSubmissions,
    NewsLinks,
    PressLicences,
    Users,
    Towns,
    AbroadPhotos,
    Places,
    Reviews,
    Stamps,
    HeldBooks,
    Roads,
    Events,
    MapViews,
    TownCensus,
    Battles,
    PresenceDays,
    GovSecDays,
    DraftLinks,
    Lists,
    ListChanges,
    Companies,
    CompanyTies,
    CompanyBooks,
    Invites,
    Walks,
  ],
  globals: [Discord, AzaniaMaps, MapSnapshot, GovSec],
  editor: lexicalEditor(),
  // A visitor asking for something they may not see (an admin-only setting,
  // a draft) is routine, not a server error worth a stack trace.
  loggingLevels: { Forbidden: 'info', NotFound: 'info' },
  secret: process.env.PAYLOAD_SECRET || 'azania-insecure-dev-secret',
  // serverURL is intentionally NOT set: media URLs stay relative
  // (/api/media/file/…), which next/image's localPatterns matches and which
  // survive domain changes between dev and production.
  typescript: {
    outputFile: path.resolve(dirname, 'payload-types.ts'),
  },
  db,
  sharp,
  plugins: [
    guardClearance,
    // File storage: Vercel Blob in production, local ./media directory in dev.
    // The plugin is ALWAYS in the array and merely `enabled`-gated on the token
    // (no token -> disabled -> falls back to local storage). It must never be
    // conditionally omitted: when omitted, `payload generate:importmap` does not
    // emit the Blob client upload handler, and then wherever the token IS set
    // (production/Vercel) Payload cannot resolve that admin component and the
    // ENTIRE admin panel renders blank. `pnpm generate:importmap` therefore
    // always runs with a placeholder token (package.json), so the handler is
    // emitted even in a shell without the real one.
    vercelBlobStorage({
      enabled: Boolean(process.env.BLOB_READ_WRITE_TOKEN),
      collections: { media: true },
      token: process.env.BLOB_READ_WRITE_TOKEN || '',
    }),
  ],
})
