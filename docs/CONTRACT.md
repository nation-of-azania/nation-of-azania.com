# Azania CMS — build contract (internal)

Shared interfaces for the parallel build streams. **Schema and file ownership
are FIXED here — do not change another stream's files or any collection/block
schema.** If something seems wrong, work around it locally and report back.

## Stack facts

- Payload CMS **3.85.2** + Next.js **16.2.6** (App Router) + React 19.2.6, TypeScript, pnpm.
- Tailwind CSS **v4** (CSS-first config in `src/app/(frontend)/globals.css` via `@theme`).
  There is NO tailwind.config.js. Utilities come from the tokens below.
- Path aliases: `@/*` → `src/*`, `@payload-config` → `src/payload.config.ts`.
- Generated types: `src/payload-types.ts` (exists after `generate:types`; import
  `Article`, `Page`, `Media`, `User`, `Category`, and block interfaces
  `CalloutBlockType`, `QuoteBlockType`, `ImageBlockType`, `GalleryBlockType`,
  `EmbedBlockType`, `Model3DBlockType` from it).
- Do NOT run `pnpm install`, `pnpm dev`, `pnpm build`, or `payload generate:*`.
  The integrator does that. You may run `pnpm exec tsc --noEmit` to check types.

## Content model (fixed)

Collections (slugs): `users`, `media`, `categories`, `articles`, `pages`.

- **articles**: `title` (text, req), `excerpt` (textarea), `content` (lexical
  richText with blocks), `slug` (unique, auto from title), `publishedAt` (date),
  `author` (rel → users), `category` (rel → categories), `pinned` (checkbox),
  `gazetteYear` and `gazetteNumber` (the entry's number in the Gazette, given
  once on first publication, read-only, unique together), `withdrawnOn` (date,
  decrees only),
  `featuredImage` (rel → media). Drafts enabled: query only
  `_status: { equals: 'published' }` on the frontend (the `src/lib/queries.ts`
  helpers already do).
- **pages**: `title`, `content` (same lexical editor), `slug`. Drafts enabled.
- **media**: upload; `alt` (req). Image sizes: `thumbnail` (480w), `card` (960w),
  `hero` (1920w). `url`, `mimeType`, `width`, `height`, `sizes.*` available when
  populated (depth ≥ 1). Accepts images and `.glb` (`model/gltf-binary`).
- **users**: `name`, `email`, `role` (`resident | editor | admin`).
- **categories**: `name`, `slug`.

## Lexical blocks (fixed schema — see `src/blocks/config.ts`)

Stored as `{ type: 'block', fields: { blockType: '<slug>', ...fields } }` nodes.

| blockType | fields |
|---|---|
| `callout` | `style: 'note'\|'decree'\|'warning'`, `title?`, `body` |
| `quote` | `quote`, `attribution?`, `attributionTitle?` |
| `image` | `image` (Media), `caption?`, `layout: 'standard'\|'wide'` |
| `gallery` | `items: { image: Media, caption? }[]`, `columns: '2'\|'3'` |
| `embed` | `url`, `caption?` |
| `model3d` | `model?` (Media, .glb), `caption?`, `autoRotate` (bool) |

## Cross-stream interfaces

- **Stream B exports** `RichText` from `src/components/RichText.tsx`:
  `<RichText data={article.content} />` — props
  `{ data: SerializedEditorState | null | undefined; className?: string }`.
  Renders nothing for empty data. All six blocks render; `model3d` renders a
  client-only three.js canvas (never imported server-side; must not break SSR).
- **Stream C consumes** `RichText` and the query helpers in `src/lib/queries.ts`
  (`getPinnedArticles`, `getLatestArticles`, `getArticlesPage`,
  `getArticleBySlug`, `getAllArticleSlugs`, `getPageBySlug`, `getAllPageSlugs`,
  `ARTICLES_PER_PAGE`). Helpers return only published docs, `depth: 2`, and
  never throw.
- **Media URLs**: use `media.url` (string, may be relative `/api/media/file/…`).
  For `next/image` pass `media.sizes?.card?.url ?? media.url` etc. Always
  handle `media` being a string ID (unpopulated) defensively:
  `typeof media === 'object'`.

## File ownership

| Stream | Owns (create/edit) | Read-only |
|---|---|---|
| B (blocks) | `src/blocks/components/**`, `src/components/RichText.tsx` | everything else |
| C (frontend) | `src/app/(frontend)/**`, `src/components/site/**` | everything else |
| D (seed/docs) | `src/seed/**`, `README.md`, `scripts/**` | everything else |

Stream C: keep the `@theme` token block in `globals.css` intact (extend below it).
Stream B/C boundary: C renders `<RichText>` inside a `.prose`-like article shell
of its own making; B's components style themselves with Tailwind utilities and
must look right on the sand background without external wrappers.

## Design tokens (Tailwind v4 `@theme` — already in globals.css)

- Ground: `sand-50` (page bg), `sand-100/200` (panels), `sand-300` (rules/borders).
- Text: `ink-900` (body), `ink-700`, `ink-500` (muted), `ink-400` (faint).
- Primary: `sea-950…100` (deep-water indigo; nav `sea-900`, footer `sea-950`, links `sea-700`).
- Accent: `saffron-600…100` (sunset ochre; hairlines, eyebrows, the crest on sea grounds).
- Seal: `coral-700/600` (reef coral; pinned documents, warnings, the wax seal).
- National colours: `flag-red`, `flag-yellow`, `flag-orange`, the paints of the
  flag of Azania (see Azania's story). They are for the flag itself and what is
  small: the tick (`<FlagTick />`), the sun wherever it is drawn, and the ribbon
  over the account pages, red above yellow. The flag's shapes are in
  `src/components/site/Flag.tsx`, for the pages and the share cards.
- The Azania Gazette: `gazette-red`, `gazette-orange`, `gazette-yellow`, the same
  three softened for large areas, and `gazette-over`, a number painted over.
- The Azanian Times: `cinnabar` (its one red; `cinnabar-line` for a hairline on
  it), `news-50…900` (newsprint, hairlines and ink).
- Azeegle Maps' second colour: `lagoon-700…300`.
- Cherry Blossom (GirlieTown's style): `blossom-900…100` — rose for text
  (700), the leaves' pink for rules (400), petals for tints (300–100),
  the palest (100) is the Gazette's paper in the style; and for GirlieTea in
  the Times `blossom-tea` (its sheet),
  `blossom-berry` (kickers and links) and `blossom-mauve` (names and dates).
  Styles fill each design's accent slots
  (`src/components/styles/slots.ts`), may swap its faces and switch on its
  box where it offers one (the Times' sheet); they never restyle a component.
- Airmail (the Times' guest column): `airmail-900…200` and `airmail-cream`.
- Discord block only: `dc-*` (Discord's own dark palette — never used elsewhere).
- Fonts: `font-display` (Alegreya — headings, titles), `font-mark` (Marcellus —
  the wordmark), `font-body` (Source Sans 3), `font-label` (the body face behind
  kickers and tags, a token of its own so a style can swap it) and
  `font-bubbly` (Fredoka — Cherry Blossom's headlines and labels). The Times:
  `font-nameplate` (Grenze Gotisch, 700 only), `font-news` and `font-story`
  (Newsreader — headlines, and running text) and `font-desk` (Archivo — its
  small print). The Gazette's Encode Sans and Fredoka are files in
  `src/app/(frontend)/fonts`, loaded with `next/font/local`, so that a build
  never waits for them. Stream C loads the others via `next/font/google` with CSS variables
  such as `--font-alegreya` and `--font-newsreader` on `<html>` (tokens already
  reference those variables; loading them activates the real fonts). The
  layout is every page's, so only the faces of the site's base dress are
  preloaded.

The sand, the serif and the small capitals are the dress of what belongs to no
paper: sign-in, the account pages, parts of the maps. Voice there: restrained,
typographic, sun-bleached rather than gilded. Not a startup landing page.

## The Gazette

`src/components/gazette/gazette.css` is the whole look; its classes begin with
`gz-`. The shared content blocks ask for the site's tokens (`font-display`,
`sand-…`, `--accent`), and the sheet points those at the Gazette's own inside
`.gazette`, so a new block needs a rule there only where it looks wrong.

- **Colours:** ink `#0a1b2a` on white, `#3f5160` for what is secondary, hairlines
  `#b4c0c8`, and the flag's three, flat: red for the masthead and for what is
  in force, orange for what is on the record, yellow for who Azania is, for the
  bar under the masthead and for the footer. They cover a lot of the page, so
  they are softer than the flag's own: red `#b62e23`, orange `#ffcb90`, a light
  apricot, and yellow `#ffd13a`. The record is quieter than what is in force:
  red is the strongest thing on a page, and the sun, in the flag's own orange,
  is the only vivid orange. Text is white on red and ink on orange and yellow;
  orange is never text, nor is anything white on it. The number of a withdrawn
  decree is painted over in `#a0521b`. No shadows, round corners or double
  rules, and no tints but behind a passage picked out: the paragraph a link
  opened, a draft's notice, a panel.
- **The flag:** the top of the front page is the flag, the red masthead over the
  yellow band with the sun on the line between them. On every other page the
  sun is half risen over the yellow bar. There is one sun a page, always on the
  horizon, never a bullet or a mark beside a word. It stands over the strip, as
  wide as the year under a number (`--sun`), and everything else in the masthead
  keeps to the paper's column, so nothing meets it however many links there are.
- **The crest** is the Government's seal: where a document is given under a hand,
  on the strip of an office, the register or a standing page, and in the footer.
- **The strip** (`.gz-row` lays it out, `.gz-paper` paints it) is one column on
  every page, 17% of a phone and never under 52 px. `--paint` is its colour and
  `--on` what is printed on it (`.gz-red`, `.gz-orange`, `.gz-yellow`, `.gz-dark`,
  `.gz-unpainted`, and `.gz-over` for a number painted over); paint always has a
  word beside it that says the same. From 1440 px an entry's paint keeps to the
  216 px beside the paper, and the strip goes on to the screen's edge in the
  record's orange, so a wide screen has no more red than a laptop. Only the
  front page's yellow band runs from edge to edge.
- **Type:** Encode Sans, one variable file. Text at 100% width, titles 112%
  and ExtraBold, the name and the numbers at 125%. Numbers of two figures and
  more are set at 75%, so that any number fills the strip (`src/gazette/figures.ts`).
  Text is hardly ever under 16 px, and nothing is set in capitals but the name.
- **Numbers:** "No.", the figure and the year stand on the strip and nothing
  else does. "In force since …" stands in the line above the title. The short
  form, 2026/2, is for quoting, in the citation line and other entries' margins.
- **Words:** the Government speaks as a government: no server, players,
  Minecraft, roleplay or Rulercraft in fixed texts, and no Chancellery, Council
  or Charter, which don't exist. The out-of-character line under the footer is
  the website's. The yellow band's, the footer's and the motto's words are
  approved as they stand (`src/gazette/words.ts`, `src/components/gazette`).
- **Styles:** an office in a style keeps the strip, the number, the crest and the
  text face; the style brings the paper (`record-ground`, `record-ink`,
  `record-quiet`, `record-line` in `src/components/styles/slots.ts`), the titles'
  face and a mark before its name.
- **Outside the site:** the share card (`src/components/og/gazette.tsx`), the
  sheet on Azeegle's stand and the feed's page (`public/feed.xsl`) repeat the
  strip, the name, the sun and the yellow bar, in the same colours. The cards
  and the feed's page have values of their own: change them with the sheet's.
  The front page's card is the flag in the Gazette's colours, with the name on
  its red.

## Azeegle News and foreign press

- Azeegle News (`hub` design, `/news`) is an Azeegle product, like Maps. Each
  item says at a glance where it leads: a branch, the Azanian Times, or away
  from the site.
- A branch is Azeegle's, by licensed firms, never the voice of its nation.
  Each article names its firm and licence. Nobody in Azania reads it first, so
  nothing says or hints that the Government approved it. No seal of state on
  it, no Gazette number.
- A link away is text only, names its host, and is `rel="noopener nofollow
  ugc"`. Nothing claims that anyone vouches for the page behind it.
- The Azanian Times is only linked to: it keeps its design and its address.
- Jokes are about Azeegle and paperwork, never about a firm, its nation or a
  player. Nothing promises that writing here leads to residence or to access.
- Real firms only on live pages. Example firms belong in local databases.

## Azania's story

What live pages may say about the nation. Everything else in the repository's
sample content (`src/seed/`) is invented: Port Azania, the harbour, the
lighthouse on Founders' Point, the sailors, the Charter, the Council.

- Azania lies inland in southern Africa, about level with Lesotho. It isn't a
  coastal or a harbour nation. Its capital is Oasis.
- It was founded by two peoples driven from their homes by Imperial Avalonia
  and the American Syndicate: the Condorians of South America and the Canadians
  of North America. The Times tells it in "From the Ashes to Azania".
- "Harbour" fits only as a refuge, which is how the motto is read: *portus
  omnibus*, a haven for all.
- The nation is built around the sun, its main theme. A great river is being dug.
- The flag is three wide to two high, its upper half red (`#ca1a0a`) and its lower
  half yellow (`#ffce00`). On the line between them, in the very middle, is an
  orange sun (`#f9801d`) 59.4% of the flag's height across: a disc half as wide
  as the whole sun, a ring around it through which the ground shows, a tenth of
  the sun's radius wide, and twelve rays, one straight up and one every 30°,
  whose feet touch each other on the ring's outer edge.
- The crest (`src/components/site/Crest.tsx`) is the sun in an open gate: an
  arch, which stands because its two sides lean on each other, with the sun's
  rays for its stones, and the river running out of it.
- It is led by Emperor Ravellen, with IPaaat as Co-Leader.

## Model3D block requirements (Stream B)

- deps available: `three@0.180.0`, `@react-three/fiber@^9`, `@react-three/drei@^10`.
- Server-safe entry component (rendered by RichText in RSC) → client wrapper
  (`'use client'`) → `next/dynamic(() => import('./Scene'), { ssr: false })` →
  Scene renders `<Canvas>`; three.js code must be imported ONLY inside Scene so
  it never ships to non-3D pages.
- Scene: drei `useGLTF` for the .glb URL, `OrbitControls`, ambient +
  directional lighting, `Suspense` loading state, auto-rotate when
  `autoRotate`, and a built-in spinning placeholder mesh when `model` is
  missing/unpopulated (it must ALWAYS render something).
- Do not fetch environment maps or any network asset besides the .glb itself.
