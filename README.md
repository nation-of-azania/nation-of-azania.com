# Azania CMS

The self-hosted content management system and public website of **Azania**, a
roleplay nation on the Rulercraft Minecraft server. One application serves
everything Azania publishes, and the admin panel where people write, editors
publish, and the Chancellery keeps order. Content lives in **contexts**,
nested as deep as needed, and each top-level context has its own look:

- **Azeegle** (`/`): the front page, of the company that keeps Azania, and
  its map, **Azeegle Maps** (`/maps`); see [Azeegle](#azeegle)
- **Government** (`/gov`): the Azania Gazette, the government's official
  record of decrees, dispatches, documents of state and standing pages
- **The Azanian Times** (`/times`): the nation's independent newspaper,
  owned by Azeegle
- **International** (`/intl`): initiatives among nations, hosted by Azania,
  where delegates from other nations publish too
- **Your account** (`/login`, `/account`): the page of whoever is signed in:
  who they are on Rulercraft, what they drew on the map, and their settings;
  made by invitation (`/join/<code>`), for players of any nation

Built with **Payload CMS 3** inside **Next.js 16** (App Router), React 19 and
Tailwind CSS v4. Local development runs on SQLite. Production runs on Postgres
(Neon) with Vercel Blob for uploads, and **every push to `main` deploys
itself**.

- [Quick start (local)](#quick-start-local)
- [Access: roles and context grants](#access-roles-and-context-grants)
- [Content model](#content-model)
- [Database adapters and migrations](#database-adapters-and-migrations)
- [Deploying: push to main](#deploying-push-to-main)
- [Claude Code cloud sessions](#claude-code-cloud-sessions)
- [Extending the CMS with custom blocks](#extending-the-cms-with-custom-blocks)
- [Scripts](#scripts)
- [Project layout](#project-layout)

## Quick start (local)

You need **Node.js ≥ 20.9** and **pnpm 11** (`npm i -g pnpm@11.11.0`; the
version is pinned in `packageManager`). Nothing else: local development uses a
SQLite file database and stores uploads in a local `./media` directory, so it
needs no external services.

```sh
# 1. Configuration
cp .env.example .env          # Windows (cmd): copy .env.example .env
#    → set PAYLOAD_SECRET to a long random string, e.g.
#      node -e "console.log(crypto.randomBytes(32).toString('hex'))"
#    (`pnpm dev` and `pnpm seed` also run without a .env, on SQLite and a dev
#    secret; `pnpm build` / `pnpm start` require PAYLOAD_SECRET.)

# 2. Install and seed
pnpm install
pnpm seed                     # creates contexts, accounts, media and articles

# 3. Run
pnpm dev
```

Then visit:

- **http://localhost:3000**: the public site (Azeegle's front page; the Government is at `/gov`)
- **http://localhost:3000/admin**: the admin panel. Sign in as `IPaaat` with
  `SEED_ADMIN_PASSWORD` from your `.env`, or `azania-dev-2026` if no `.env`
  sets it.

The seed also creates **demo accounts** so you can try every access level
right away. They exist only in your local database. Production never gets them
(see [First deploy](#first-deploy)). Their people are fictional.

| Username   | Access                                   | Password               | Writes as                              |
| ---------- | ---------------------------------------- | ---------------------- | -------------------------------------- |
| `keeper`   | Editor                                   | `azania-editor-2026`   | Ione Harrow, Keeper of the Light       |
| `marlo`    | Resident, *Publish* in the Times         | `azania-times-2026`    | Marlo Tidewell, Harbour Correspondent  |
| `resident` | Resident, *Write drafts* in Government   | `azania-resident-2026` | A Resident of Azania (no profile)      |
| `delegate` | Resident, *Manage* International         | `azania-delegate-2026` | Ilse Varnholt, Delegate of Norvessa    |
| `casi`     | Resident, *Publish* in GirlieTown, *Write drafts* in GirlieTea | `azania-girlie-2026` | DefinitelyCasi, GirlieTown |

Usernames are case-insensitive: Payload stores them lowercased, so `IPaaat`
and `ipaaat` are the same account.

### No email, anywhere

Accounts are **username + password only** (`auth.loginWithUsername` in
`src/collections/Users.ts`). Users carry no email address at all, because the
nation owns no mail domain. No email adapter is configured either: if anything
ever tried to send mail, Payload would write it to the **server console
instead of sending it**. If someone forgets their password, an admin sets a new
one in the panel (Users → edit → New Password).

### What the seed creates

`pnpm seed` creates a demo nation with placeholder lore: a coastal trading
nation with a harbour capital, Port Azania, and a lighthouse on Founders'
Point. None of it is Azania's real story (that is in `docs/CONTRACT.md` →
Azania's story), so never carry it over into a live page. It includes thirteen contexts (the four top-level ones, Azeegle News with no branch yet, two Government
offices and GirlieTown, two Times desks and the GirlieTea column, and
International's Transport Catalogue › Road Initiative › Case Studies, four
levels deep), six accounts, nine byline profiles (IPaaat as Co-Leader in
Government, Editor-in-Chief of the Times and Representative of Azania in
International, a shared "Luixtiter, Chancellor" and "The Editors",
DefinitelyCasi for GirlieTown, and the demo staff), four media items (two
generated banner images, the Lighthouse `.glb` and a Litematica build), the
About page, the page on who may write in Azania, and fourteen articles that exercise every content block:

- **Government:** the Charter (a pinned decree), *"The Lighthouse on Founders'
  Point, Relit"* (an interactive 3D model you can orbit), the Founding Day
  explanation from the Chancellery, *"The Long Mole Is Complete"* in Public
  Works (embed, gallery and a Litematica build), and a resident's **draft**
  proposal that demonstrates the review workflow.
- **Times:** a lead story, an analysis that quotes a Discord exchange, a
  markets report and an opinion piece.
- **GirlieTown**, in its Cherry Blossom style: a statement in the Gazette and
  a GirlieTea column in the Times.
- **International:** the Transport Catalogue's opening announcement, the
  delegate's road standard RS-1, and a case study four levels deep.

The seed is **convergent**. Every entry (context, user, profile, media item,
article, page) is looked up by a natural key and created only if it's missing.
Re-running it completes anything a failed run left out, and it never duplicates
or overwrites what already exists. To rebuild locally from scratch, delete
`azania.db` (and optionally `./media`) and run `pnpm seed` again. A read-only
check of the seeded content:

```sh
pnpm payload run src/seed/verify.ts
```

## Access: roles and context grants

Three things describe a person here. Their **role** sets their reach, their
**context grants** give a resident access to particular contexts, and their
**byline profiles** are how they're credited (see
[Bylines](#bylines-and-profiles)).

| Role (stored value)        | Can                                                                          |
| -------------------------- | ---------------------------------------------------------------------------- |
| **Guest** (`guest`)        | A writer from outside Azania: as a resident, but never a member, so lists shown to members stay hidden (`src/access/lists.ts`). Given *Write drafts* in a column such as the Times' Guest Column, where a Times editor reviews and publishes. |
| **Resident** (`resident`)  | Their own account on `/account`. Without grants, nothing else, and no admin access. With grants, the admin panel, limited to the granted contexts. |
| **Editor** (`editor`)      | Publish anything in every context; manage media and every profile; use every block. |
| **Admin** (`admin`)        | Everything, plus accounts, grants, top-level contexts and their designs.     |

The Gazette and the Times are written by Azania's own people. A grant there
does nothing for a guest, or for a player who doesn't live in Azania, unless
the context (or one above it) is marked *Open to invited guests*, as the
Guest Column is; an admin who gives one anyway is told
(`src/access/scope.ts` → `within`, `src/collections/Users.ts`). A firm from
another nation appears in Azeegle News instead: see
[Foreign press](#foreign-press).

### Context grants

An admin grants a resident access under Users → edit → *Context access*: a
context and a level. A grant covers that context **and everything below it**.

| Level            | Can                                                                          |
| ---------------- | ---------------------------------------------------------------------------- |
| **Write drafts** | Write articles there and edit their own, as drafts. Never publish.          |
| **Publish**      | Also publish, edit and pin anyone's articles there, publish standing pages, use the 3D model and Litematica blocks, and sign with the shared bylines of those contexts. |
| **Manage**       | Also create, rename, move and delete sub-contexts below the granted context. |

A delegate from another nation, for example, gets *Manage* on International.
They run their initiatives there and build them out as deep as they like, but
they never see Government's drafts and can't touch the Times. Grants are read
from the database on every request (`src/access/scope.ts`), so a change
applies at once, even to someone already signed in.

Residents without grants are kept out of `/admin` and sent to `/account`.
`Users.access.admin` decides on every admin request, and Payload's
"Unauthorized" page is replaced by a redirect
(`src/components/admin/RedirectToAccount.tsx`).

### Your account

`/account` is the page of whoever is signed in, and only they see it. It's
about the player, from Azania or any other nation, since most people with an
account never write a word. In order:

1. **You in the game**: a card for each name they play under, with its head,
   the town it lives in (or rules) and its nation, linked to their pages on
   Azeegle Maps, under a picture of the town's own ground; and what they may
   do on the map, in plain words; and **Your players**, the names on their
   account, which an admin confirms or changes (or they add themselves, while
   walks are on: *Sign-up*, below); until there's one, the code to post.
2. **What you've drawn**: their places, roads and events, newest first, with
   the town, in any nation; and what's been taken off the map, of theirs or
   by them, to put back while it's kept.
3. **Places you own**: theirs, and the ones they've asked for; and for a
   mayor, the residents' questions of whose place is whose, to answer there.
4. **Your writing**: only for those who may write, or once did: articles,
   grants, bylines and the way to the Publishing Desk.
5. **Settings**: display name and password.

Everything about the player is read in `src/lib/playerPage.ts`, for their own
id and names alone. Azania's towns come from the database. Only a name that
isn't in one of them is looked for in the world, in the one parse of the
marker file the server shares (`getWorld`), or as last saved while the
Rulercraft map is down, and that part is streamed in after the page; the page
says so when a town can't be known. The pictures' tiles go from the Rulercraft
map straight to the browser. The page is made on each visit, so it's kept to
a few small queries, and an account without a player name never reads the
world.

Everyone manages their own account there, not in the admin panel. The names
they play under come from their invitation, or are typed in by an admin
(Users → *Java name* and *Bedrock name*), since on Azeegle Maps
they decide which towns someone lives in, and so may draw in: nobody may claim
another player's name. The Java name (`minecraftName` in the
code) is also their head on bylines (byline profiles follow a change). The
Bedrock name is the one they play under on a phone, tablet or console, which
Rulercraft writes with a dot in front (`.Name`; the dot is added if left out).
To the server they are two players, each with a town of its own, so both
towns count as theirs; either name may be left empty
(`src/fields/minecraftName.ts`, `playerNames` in `src/maps/cartography.ts`).
Changing the password asks for the current one and
signs every other device out (`src/app/(frontend)/account/actions.ts`). The
actions run as the signed-in user with access control on, so nobody can
change their own access level. A forgotten password, or sign-in name, is an
admin's to see to, under **Administration → Users**: they set a new password
and tell the player, who changes it on their own page.

Being signed in means nothing by itself: a guest is signed in too. Payload's
own defaults say otherwise, so what they leave open is closed in the
collections: **past saves** (`readVersions`, drafts among them) are for the
writer, those who publish there and staff; the map's for staff; lifting a
locked account is the admins'. And since a hidden field can still be asked
about, a filter or a sort that leans on an article's author or a profile's
owner is answered only from those the asker may see
(`src/access/unsigned.ts`). `pnpm test:access` asks as a visitor, a guest, a
resident, a publisher, an editor and an admin, on the seeded development
database; add to it with anything new an account may read or do.

Enforcement happens on the server, twice. Collection and field **access
control** (`src/access/`) restricts reads, writes and specific fields (for
example, only those who can publish in an article's context can pin it, and
only admins can grant access). **Hooks** on the collections reject writing
outside one's contexts, publishing without the *Publish* level, slipping an
exhibit block into the content, or signing with someone else's profile,
however the request arrives.

### Sign-up

Accounts are for players of any nation, by invitation, and only admins
invite. Under **Administration → Invitations** they enter the player's
Minecraft name (with the dot, for Bedrock), save, and send the link,
`/join/<code>`. Whoever opens it chooses a sign-in name and a password, and
the account is made with that name on it. No email is asked for, and nothing
about the real person. The admin vouches for the name: until it's used, the
link is as good as the account, so it goes to that player alone.

**Azania's own and everyone else** are invited the same way. An account made
by invitation is a *Player*: it counts as a member of Azania while the name on
it lives in one of Azania's towns, as the Rulercraft map lists them, and as
someone from elsewhere otherwise, and that follows them when they move. An
admin may still make someone a *Resident*, a member wherever they live.
*May add photos* is ticked by hand, too (Users → Azeegle Maps).

**An open link** is an invitation with the name left empty, to post in public:
good for as many accounts as it says (up to 500), until when it says, or until
it's closed. Whoever uses it says which player they are, and can only look
around until an admin confirms it. Their page shows a code of five characters
to post, in the game or on Discord. The admin sees who posted it, opens the
link in their message, or `/confirm`, where all who wait are listed, and
presses once: then the player is on the account. The code is for that one
account and that one name (another name gets another code), it opens nothing,
and only admins can look it up; the name someone signs in with stays private,
since five wrong passwords lock an account, though `/confirm` finds an account
by it, too. In the game, the chat shows who's speaking; on Discord anyone can
call themselves anything, so there it takes knowing whose account it is. All of
it is in `src/lib/claims.ts`, and `pnpm test:standing` checks it.

One account a player: nobody is invited, or gets in, whose player already has
one. An invitation's places are counted in one step by the database
(`takePlace` in `src/lib/invites.ts`), so a rush can't overfill it.

#### Proving a player by walking (off)

Until 23 December 2026 nobody vouched: whoever opened an invitation walked to
two spots in the game to prove which player they were, and a player could
add a name, or get back a password, the same way. It's **turned off for now**
by `WALKS_ON` in `src/maps/walk.ts`; the server refuses every step of it, and
the pages say to ask an admin. Set to `true`, it all works again, for
invitations that name nobody. How it works:

**What the walk proves**: that whoever is at the page can move that player,
now. The spots are random, 24 to 44 blocks apart and told one at a time, and
the server reads the live map itself, twice, before it counts one as reached
(`src/lib/walk.ts`). **What it can't**: tell that a Java name was given up and
taken by someone else, or that a player was talked into walking for another,
which is why the pages warn of it. It needs the player in the main world and
visible on the Rulercraft map.

**Limits**: 7 minutes for the walk, then 20 to fill in the form; for each
player, 8 walks a day to join, 8 to add a name and 6 for a password; 400 a
day for everyone together. One account a player. Someone who signed
themselves up needs an admin's word before adding photos (Users → *May add
photos*).

The walk is one component (`src/components/members/walk/Walk.tsx`) for a new
account, a name added and a forgotten password. The page follows the player
in the live feed through the `/maps/feed` rewrite, which runs no function:
every 4 seconds while choosing, every 2 while walking, never in a hidden tab
or once it's done. A whole sign-up is some 60 to 150 CDN requests and about
half a dozen function calls, two of which wait some 3 seconds on the map.

## Content model

Collections (`src/collections/`):

- **Contexts**: where things are published, as a tree. See
  [Contexts and designs](#contexts-and-designs).
- **Articles**: title, excerpt, rich-text content, auto-generated slug,
  author, byline, a **context** and a **type** (the types depend on the
  context's design), featured image and a `pinned` flag. Drafts and autosave
  are on. `publishedAt` is stamped on first publish and can be backdated.
- **Pages**: standing pages (About, …) served under their context, e.g.
  `/gov/about`. Same editor, with drafts enabled.
- **Media**: uploads with required alt text. Images get `thumbnail`, `card`
  and `hero` renditions. It also accepts audio, `.glb` 3D models and
  `.litematic` schematics.
- **Profiles**: byline profiles, one per role a person writes in. See
  [Bylines and profiles](#bylines-and-profiles).
- **Users**: accounts. Display name, username, Java and Bedrock names (one
  column of the list, the Bedrock one marked with a phone), role
  (`guest | resident | editor | admin`) and context grants. No email; see
  [No email, anywhere](#no-email-anywhere).

### Contexts and designs

Contexts nest as deep as needed: *International › Transport Catalogue › Road
Initiative › Case Studies* is four levels. Each top-level context has a
**design** (set by admins), which dresses everything below it and decides
which article types exist there:

| Design            | Used by           | Article types                                         |
| ----------------- | ----------------- | ----------------------------------------------------- |
| **Gazette**       | Government        | Dispatch, Decree, Statement, Explanation, Notice      |
| **Times**         | The Azanian Times | News, Feature, Analysis, Opinion                      |
| **International** | International     | Announcement, Standard, Resolution, Report, Case study |
| **Underground**   | Illegal papers, any number | Leaflet, Leak, Manifesto, Story, Worry, Small ad |
| **Azeegle News**  | Azeegle News      | News, Feature, Analysis, Opinion                      |

URLs follow the tree:

- `/<top>`: the context's front page
- `/<top>/articles`: its archive, filterable by type (`?type=decree`)
- `/<top>/articles/<slug>`: an article, wherever below `<top>` it sits
- `/<top>/<sub>/…`: a sub-context, listing everything below it
- `/<context path>/<slug>`: a standing page

A context has a name, a URL slug (unique among its siblings; `admin`, `api`,
`account` and the site's other paths are reserved, as is `articles` right
below a top-level context), a tagline, an intro, an optional emblem and
style (sub-contexts without their own inherit them), an order, and *Show in
navigation*. A context that still holds anything can't be deleted. Old Times
links (`/times/<slug>`) redirect to `/times/articles/<slug>`.

A new design is code: add it to `src/contexts/designs.ts` and build its views
in `src/components/designs/` (`types.ts` lists what a design renders).

**Gazette** is the Government's official record (`src/components/gazette`),
printed like a public sign: white paper, one family of type (Encode Sans),
and the flag's three colours, each with one meaning and softened to be read
beside.

- **The strip says what an entry is.** Every page has a painted strip down its
  left edge with the entry's number on it: red for a decree in force, a light
  orange for what is on the record, yellow for who Azania is. A decree that was
  withdrawn turns orange, and its number is painted over. The line above the
  title says it in words, "In force since 29 October 2026", so nothing hangs
  on the colour alone.
- **The top of the front page is the flag**: the red masthead, the yellow band
  that says who Azania is, and the sun on the line between them. On every
  other page the sun is half risen over a yellow bar.
- **Every entry has a number**, counted by the year: 2026/2 is No. 2 of 2026.
  An article gets the next one when it is first published in the Gazette, by
  the year of its date, and it is stored with it (`gazetteYear`,
  `gazetteNumber`; nobody can write them). It keeps it whatever happens after:
  another date, being unpublished and published again. A draft has none, and
  its strip isn't painted yet.
- **A decree is withdrawn, not deleted**: *Withdrawn on*, in the article's
  sidebar, is the day it stopped being in force. It stays on the record.
- **A decree's paragraphs are numbered by the page**, each a link of its own
  (`…#p3`); notes, headings and blank lines between them aren't counted, and
  the lists under a paragraph belong to it. A **Sanction list** block is a
  schedule, numbered on its own. *To quote it* at the end gives the short
  form, "Azania Gazette 2026/2, para. 3", with a button that copies it.
- **The front page prints the start of its newest entry**, whole paragraphs
  up to a length (`src/gazette/body.ts`), and beside it what is in force: the
  sanction lists and the decrees, pinned ones first.
- **The register** (`/gov/articles`) lists the entries by year and number,
  filtered by type (`?type=decree`) and searched by title, number, year or
  office (`?q=2026/2`).
- **The Government speaks as a government.** Its own words never mention the
  server, players or Minecraft, and one line under the footer, the website's
  own, says what Azania is out of character.

`pnpm test:gazette` checks the numbers, the search and the paragraphs.

**Times** is a grand old paper of record (`src/components/times`):
blackletter nameplate (Grenze Gotisch), Newsreader for headlines and
stories, Archivo for the small print, black ink and one red, cinnabar, on
newsprint.

- **The joke is in the furniture.** The Times calls itself independent and is
  owned by Azeegle, and says both with a straight face: in the two boxes and
  the band of the front page's masthead (`Masthead.tsx`), and in the seal and
  the statement of independence in the footer (`Footer.tsx`), which the front
  page, the archive and the desks carry.
- **No jokes on an article.** Its real stories are about a war and a genocide,
  so a story, a standing page and a draft have a small masthead and a footer
  that says *An Azeegle company* and no more. Keep it that way, link previews
  included.
- **The front page has no places to fill.** `compose.ts` lays out however many
  stories there are, with or without pictures: a lead, the next one to three
  beside it where they come out about as tall, and the rest in rows of one
  to four that reach the edge. Desks with nothing on the page are listed under
  it.
- **"No. 12"** on the band is the number of stories the paper has published,
  its desks included: one count each time a page is rebuilt. Today's date
  is the reader's own, written by the browser (`Today.tsx`), since the page is
  cached.

**Underground** is the rebel press (`src/components/underground`): papers
printed at night on the back of Azeegle's forms. It carries any paper's
name, emblem and tagline, and has none of its own.

- **What a paper lists is a cork board, what is opened is a sheet.** Its
  front, sections and back issues are the board. A leaflet, a leak or a
  manifesto is taken down and read as a page on its own coloured paper; a
  story, a worry or a small ad is read whole where it hangs, up to about 110
  words, and has its own page and link all the same. When one of the first
  three pieces is a long one it hangs large. How a piece hangs follows from
  its id, so it never moves (`lay.ts`), and the order on the page is pinned
  first, then newest.
- **One ink, and one more.** Everything is printed in the same violet; the
  second ink is one of four, chosen by the context's slug. To choose it by
  hand, name the slug in `inks.ts` → `CHOSEN`. It never sets text.
- **The snapshot at the foot is a render.** The Azeegle form taped in under
  every page (`FormSnapshot` in `OtherSide.tsx`) was modelled in Blender and
  graded like a bad flash photo; nothing in it is stock, and the scene isn't
  kept. The full-size original is `docs/azeegle-form.jpg`; the page serves two
  WebP copies as they are, without the image optimiser. Screen readers get the
  words from `AzeegleForm`, so a change there needs a new picture.
- **Writers are anonymous.** Without a byline profile an article is unsigned,
  on its page, in the feed, on the card and in Discord; it never falls back
  to the account's name, as the other papers do. The desk leaves an empty
  byline empty here, a profile made for such a paper is a pen name and takes
  nothing from its owner, and the account behind an article is shown only to
  its writer, those who publish the paper and staff (`canSeeAuthor` in
  `src/collections/Articles.ts`; a profile's owner, `canSeeOwner` in
  `src/collections/Profiles.ts`, only to the owner and staff).
- **Azeegle doesn't carry it.** It isn't on the front page's stand, and its
  articles aren't in `/feed.xml`, which is the nation's; each paper has its
  own feed. The other papers' menus do list it unless *Show in navigation*
  is off.
- **It mocks the company, never a person.** No players, no accusations, and
  nothing that passes for a real warning, form or sign-in. The footer says
  that it is fiction; keep that line.
- **The first one is The Off Switch** (`/the-off-switch`), opened by a
  migration with two demo pieces: a pinned leaflet that explains to writers
  how the board is used, and an unsigned worry. All of it is ordinary
  content, to be renamed, edited or deleted in the desk.

### Foreign press

**Azeegle News** (`/news`, the Azeegle News design) is a hub fed by three
kinds of source, mixed newest first (`src/lib/press.ts` → `getNewsFront`):

- **Branches**, one for each nation (`/news/<nation>`): articles by licensed
  firms from there, hosted here. Several firms may share a branch. It's
  Azeegle's, not that nation's voice, and is a 404 until something in it is
  published.
- **Links** to firms' own websites: a headline, a line and an https address.
  The server never reads the page behind one.
- **The Azanian Times**' newest articles, as links into the Times, which
  stays written by Azania's own people.

A firm needs a licence from Azania's staff; from then on it publishes itself.
`/news/who-may-write` is the page to send someone to who asks whether they
may write in Azania.

1. **Apply**, at `/account/press`, with an account that has a player: the
   firm's name, its nation, what it covers, who runs it, and whether it
   publishes with Azeegle or on its own website. One application or licence
   to an account, three applications in 30 days.
2. **Decide**, under *Foreign press → Press licences*. Editors and admins see
   who asks and whether anyone behind the firm, or its nation, is on a
   sanction list, staff-only lists included; granting it all the same takes a
   tick. Correct the nation's spelling before granting: the branch is named
   after it. A grant finds or opens the branch, gives the firm's people
   *Write drafts* there and makes their bylines. Staff can add other accounts
   as writers on the licence. Don't set any of this by hand.
   **An owner**, if the firm likes: whoever holds the licence names a company
   of Azeegle Business they keep, on `/account/press`. Azeegle News then says
   whose the paper is, and the company's page lists it. Who owns that company,
   players or other companies, the register says. Its keeper can take its name
   off a paper at their desk, and staff can set any on the licence. While a
   company is closed or struck, readers aren't told of it.
3. **Publish.** The firm publishes an article from its sidebar or from
   `/account/press`, and it's up at once; so is a change to one, drafted
   beside it and published the same way. A firm with its own website puts up
   links there instead, to pages on that website only. Each time, whoever
   publishes confirms one sentence: that it says nothing negative about
   Azeegle directly (`VOW` in `src/press/licence.ts`). Nothing goes up without
   it, and *Foreign press → Articles published* and *Links away* keep who
   confirmed what, and when. Ten articles and ten links a day at most.
4. **Take down**, if it must be: staff with a note, in the article's sidebar or
   on the link, and then only staff put it back; the writer whenever they
   like. The page behind a link can change after it went up.

| Decision      | What was published                   | The firm                        |
| ------------- | ------------------------------------ | ------------------------------- |
| **Refused**   | There is nothing                     | Reads why; may apply again      |
| **Suspended** | Stays up, articles under a notice    | Writes and publishes nothing    |
| **Withdrawn** | Taken down; articles kept as drafts  | Keeps its texts, writes nothing |

A suspended or withdrawn licence can be granted again; the firm then
publishes its articles anew, and staff put its links back. There is no email,
so decisions, their reasons and notes are read on `/account/press`; the desk's
first page lists the applications to decide and what firms published lately.

The rules are the collections' own (`src/collections/PressLicences.ts`,
`PressSubmissions.ts`, `NewsLinks.ts`, `Articles.ts` → `keepPressRules`; what
they share is in `src/access/press.ts`, the limits in `src/press/licence.ts`),
so they hold however a request arrives; `pnpm test:press` tries them. A firm's
writers upload pictures only, 4 MB at most, and those are named at random and
unlisted (`held`) until an article with them is published. What foreign firms
write isn't in `/feed.xml`, and is announced in Discord only through a channel
chosen for its branch or for Azeegle News.

### Styles

A **style** is a hand-made look that belongs to someone in Azania, layered on
a design: **Cherry Blossom** is GirlieTown's, after Minecraft's cherry trees.
It stays within the brand. A GirlieTown statement is still a Gazette record,
on pink paper beside the Government's own strip and number,
and a GirlieTea column is still the Times, set off by pink accents and
small blossom marks. A style can go further inside a post where its owner
asks: Cherry Blossom sets headlines and labels in a bubbly face, and in the
Times a GirlieTea post is printed on a pink sheet, its whole page between the
paper's masthead and its footer, and a pink card wherever it is listed.
**Airmail** is the Times' guest column's, for writers from outside Azania
whose drafts a Times editor publishes: a post is still the Times, on a sheet
dressed as an envelope — cream, with airmail chevrons along the edge in the
writer's cobalt and the paper's cinnabar — its kickers typed like a
postmark and reading *From abroad* on every post, a paper plane before them
on its own page, and a standing note under the byline that the views are the
writer's own, so a reader sees at a glance that this is an outside voice the
paper hosts. Each style has a variant for every design it supports.

- **Admins give a context a style** (Contexts → Style), and everything below
  it inherits the style. A sub-context can set another style, or *Plain* to
  stop inheriting.
- **Articles wear their context's style**, on their own page and wherever
  they're listed: front pages, section pages, archives. An author can set an
  article to *Plain* instead. A context's style can't be picked on an
  article elsewhere; only styles marked `open` in code could be.
- **A style is code:** add it to `src/contexts/styles.ts`, build its
  variants in `src/components/styles/`, run `pnpm migrate:create` (the
  choices are a Postgres enum) and commit the migration.

### Bylines and profiles

An article is credited through its **byline**, a profile with a **name**, a
**role**, and the contexts it's used in (each including everything below it),
e.g. "IPaaat, Co-Leader" in Government and "IPaaat, Editor-in-Chief" in the
Times. One account can hold any number of
profiles. The avatar is the player's **Minecraft head**, looked up from the
profile's Java name (loaded by the browser straight from mc-heads.net, not
through Vercel's image proxy, which would spend a transformation on it every few
hours for nothing), unless an image is uploaded instead.

- **Everyone manages their own** profiles under Content → Profiles, for the
  contexts they can write in; editors and admins can manage all of them. Name and Java name default to the
  owner's; a Bedrock player has no head to show, so their initials stand in.
- **Shared profiles** have no owner: "The Editors", or someone who has no
  account yet. Anyone who can publish in their context can sign with them.
- **The byline must fit:** one of the author's profiles (or, for those who
  can publish there, a shared one) for the article's context. A new article gets the author's
  first matching profile, and changing the author switches it to theirs.
  Without any profile, the byline falls back to the author's display name.
- **When a role ends**, switch its profile off (*Active*) instead of renaming
  it: past articles keep the title they were written under, and new articles
  can no longer choose it.

### Link previews

A link pasted into Discord unfurls as a clipping of its paper: the page's
Open Graph tags name the publication (`og:site_name`), the title and
summary, and a 1200×630 card drawn at **`/og/<path>`** in the design's own
voice (`src/components/og`): a page of the Gazette, with its strip, its
number and how the entry stands, the
Times' blackletter nameplate over a story, or its whole masthead for the
front page, the registry's Plex and verdigris, an
underground sheet on its own paper with a photograph in one ink;
Cherry Blossom's rose, Fredoka and pink sheet where a context wears it. The
embed's side bar (`theme-color`) is the design's colour, or the style's.
Every public path has a card (`/og/times` is the front page's), an unknown
one gets the nation's, and a Discord webhook can ask for one directly.
Under a short headline the card sets the article's excerpt as a standfirst,
as many lines as the room allows, so a one-line title doesn't leave the
card half empty.

A page of [Azeegle Maps](#azeegle-maps) unfurls as a clipping of the map
itself (`src/lib/ogMaps.ts`, drawn by `src/components/og/maps.tsx`): the
panel beside the picture, as the map shows it. A town's card frames its
claims, with the ruler's head, `/t spawn <Town>` and Towny's figures; a
held site's frames its claims in gold around its mark, with what it pays,
its terms and the nearest town's spawn, since a site is nobody's; a
place's has its pin, large, and its lines; a road's its whole course, picked
out in gold; an event's its pennant beside a calendar leaf, the time in UTC;
`/maps/nation/azania` the heartland with every town named. The rest of the
world has cards too: `/maps` the whole world, each nation's ground in its
colour and the great ones named; another nation its heartland and towns; a
town abroad, a site another nation holds and the server's own trading
outposts and landmarks the same as Azania's would. The picture is the same
clipping `/mapclip` draws, at the card's size, with the roads and places
around it; the towns' names are set over it. When the Rulercraft map isn't
answering the card goes out without the picture — the sea, and a word — and
is cached only briefly, like any card drawn without one of its pictures.

The route runs in Node with `next/og` (Satori), so it reads the fonts as
static TTFs committed under `src/app/(frontend)/og/fonts/` and fetches
heads and pictures itself, with a short timeout and a monogram or blank
in place of anything slow. Cards are cached for a year at the CDN; the
page's metadata versions the URL (`?v=<updatedAt>`) so they turn over
with the page. Nothing says when the world abroad last changed, so the
world's, a nation's and a town's abroad are kept a week (`unversioned`).

### RSS feeds

Every context has an RSS feed of its published articles and those of
everything below it, newest first, thirty at a time: `/gov/feed.xml` is
the whole Gazette, `/gov/girlietown/feed.xml` the town's record in it,
`/times/girlietea/feed.xml` the column, and `/feed.xml` everything the
nation publishes (so no underground paper, and nothing from Azeegle News). Each item carries the article's title and permalink,
its first publication date, the byline's name (never an address; accounts
have none), its type and context as categories, the excerpt, the full
text as HTML (pictures and galleries as themselves, a panel as a bordered
aside around its content, a map as its clipping, a player as the still
render of their skin, the 3D and Litematica exhibits as a note and a link
to the page) and its
link-preview card as `media:content`, so a Discord RSS bot unfurls it the
way a pasted link does. The channel is named after the paper ("GirlieTea
· The Azanian Times"), described by the context's tagline and pictured by
its emblem.

Every page names its feeds in its `<head>` (its context's, the paper's
and the nation's, most specific first), so a reader or browser extension
finds them from any URL, and each design shows a *Subscribe* link where a
reader would look for one: *Follow by RSS* at the foot of the Gazette's
pages, under a desk's name in the Times and in its colophon,
beside "The full register" in International and in its colophon, each in
the paper's own ink and, under Cherry Blossom, in GirlieTown's rose.
Opened in a browser, a feed renders through `public/feed.xsl` as a page
in the paper's colours that says what a feed is and how to subscribe;
feed readers ignore the stylesheet.

The feeds are built by `src/lib/feed.ts` (the HTML by `src/lib/feedHtml.ts`)
and served by `src/app/(frontend)/feeds/[[...path]]/route.ts`;
`next.config.ts` rewrites `/feed.xml` and `/<context path>/feed.xml`
there, since a route can't share a segment with the catch-all page, which
is why `feeds` is a reserved top-level slug. A feed is cached for five
minutes at the CDN and served stale for an hour while a fresh one is
built, so a new article reaches subscribers within minutes of publishing.

### Live preview

The article and page editors have a **Live Preview** button (the eye icon
beside *Publish changes*): it opens the real page, in its context's design,
beside the form, with phone, tablet and desktop widths, refreshed after every save.
Autosave runs every 1.5 seconds, so it follows your typing closely. The
**Preview** button next to it opens the same draft in a new tab.

It works through Next.js draft mode: `/preview` (`src/app/(frontend)/preview`)
checks that you're signed in with admin access, turns draft mode on for your
browser only, and the pages then render the latest draft *you* may read (`src/lib/preview.ts`, `src/components/PreviewTools.tsx`). Outside the
admin a bar marks the page as a draft preview, with *Exit preview* to return
to the published version. Visitors never see drafts.

### Draft links

To show a draft to someone without an account (a council member, a
reviewer, or a Claude Code cloud session, which has no production
credentials and can only fetch public pages), the article editor's
**Share the draft** panel makes a link: `/draft/<token>`
(`src/app/(frontend)/draft/[token]`). It shows the article's *latest* draft,
later edits included, in the design of the context it will appear in, with
a note that it's a draft and until when the link works. A link lasts a day,
a week or a month (never longer), can carry a note on who it's for, and is
revoked by deleting it, from the same panel or under **Administration →
Draft links**. Anyone who may edit an article may share it; staff see and
revoke every link, everyone else their own (`src/collections/DraftLinks.ts`).
The pages are never cached or indexed, and send no referrer, so the token
stays with the people it was given to. An expired link says so; an unknown
one is a 404.

Article and page content is a Lexical rich-text field with twelve custom blocks
(schema in `src/blocks/config.ts`, renderers in `src/blocks/components/`):

| Block       | Purpose                                                                  |
| ----------- | ------------------------------------------------------------------------ |
| `callout`   | Boxed aside in `note`, `decree` or `warning` style, with an optional title. |
| `panel`     | A plain bordered box around any content — paragraphs, headings, lists and every other block (a news update inside a feature, a side story, a box of facts) — with an optional small label and a tint: `plain` (a border only), `neutral`, `cool`, `warm` or `alert`, each design in its own colours, GirlieTown's in rose. Panels don't go inside panels. |
| `quote`     | Pull quote with optional attribution and attribution title.              |
| `image`     | A single captioned image, in `standard` or `wide` layout.                |
| `gallery`   | Grid of captioned images in 2 or 3 columns.                              |
| `embed`     | YouTube/Vimeo player from a URL; other URLs render as a link card.       |
| `discord`   | An exchange quoted from Discord, rendered the way Discord renders it. See below. |
| `map`       | A piece of the map as a figure: a clipping around a Towny town or a pair of coordinates (claims outlined, the town's facts), or a **map view** drawn on Azeegle Maps with its highlights; still, or one readers can move. See below. |
| `sanctions` | A sanction list: who is on it now, one change as recorded, or its changelog as it grows. See [Lists](#lists-and-the-sanction-list). |
| `skin`      | A player's Minecraft skin as a portrait: turnable in 3D, with a still render before it loads and wherever WebGL is missing. See below. |
| `model3d`   | Interactive three.js viewer for a `.glb` from the media library, with optional auto-rotate (editors and admins only). |
| `litematic` | Interactive viewer for a Litematica `.litematic` build (editors and admins only). |

The Litematica viewer draws blocks with vanilla Minecraft textures. Those are
Mojang's, so **they are never committed**: `scripts/fetch-mc-assets.mjs`
downloads them into `public/litematic/` (gitignored) before every `dev` and
`build`.

### Quoting Discord

The `discord` block replaces the screenshot people usually paste. Give it a
list of messages in order and it lays them out the way the client does:
40px avatars in a 72px gutter, with **consecutive messages from one author
grouped under a single name and timestamp**. Each message can carry an image or
an audio clip (played in a Discord-style player), an `edited` flag, or a
*Repeat the name* tick that breaks a group where Discord would, at a gap in
time. Avatar, role colour and the bot tag are set **once per person**; later
messages from the same name reuse them.

Message text takes Discord's own markdown: `**bold**`, `*italic*`,
`__underline__`, `~~strike~~`, `` `code` ``, ```` ```code blocks``` ````,
`> quotes`, `||spoilers||`, links, `@mentions` and `#channels`. It's parsed
into React elements, never HTML, so a pasted message can't inject markup.
Emoji come out at Discord's sizes: a little larger than the text in a line,
and large ("jumbo") when a message is nothing but emoji, up to thirty.
`pnpm test:discord` covers the parser, including that escaping.

A message written in another language can carry its **translation**, in the
same markdown: it's shown under the original, marked as a translation.

### Lists and the sanction list

**Lists** (admin → Lists) hold players, named outright or through the
**town** or **nation** they live in: a town's or nation's residents are on a
list for as long as they live there, less the towns (one held by
occupation, say) and players its entry leaves out. Each entry can carry
the list's **classes** ("Indefinite", "War crime", "Moral code") and a
reason. `src/lists/resolve.ts` renders a list down to player names against
the map; `pnpm test:lists` checks it.

Every change is written to the list's **changelog** (admin → List changes),
with what it did to the players: an edit, with the *Note for this change*
saved alongside (the decree that ordered it, say), or the map's watch
seeing people move in or out of a listed town or nation, within minutes of
the map showing it (`src/lib/lists.ts`, run by the watch in
`src/lib/watch.ts`). A reading of the map that can't tell who lives where
changes nothing. Each player keeps the date they came onto the list.

A list's **visibility** says who may read it, through the API too: the
public, anyone signed in, or staff. Its **kind** says what it is, and only
a kind the site knows how to show is shown; there is deliberately no page
of every list, since lists mean very different things. A *plain* list is
data for other features (the guilds to come). A *sanction list* that's
public belongs to a publication (its context) and is shown:

- on its own page, `/<top>/sanctions/<slug>` (`/gov/sanctions/…` for the
  Gazette's), with every player on it, why and since when, what it names,
  its classes and its changelog, and the outlaw commands
  (`/town outlaw add <name>`) for a mayor to copy;
- on its publication's front page;
- in an article, through the **Sanction list** block: who is on it now
  (optionally only through one town or nation), one change as recorded
  (the save that added those a decree names), or its changelog as it grows
  (the residents moving in and out of a listed nation, with dates).

Lists are kept by editors and admins; only admins delete one.

### Showing the map, and a player

The `map` block puts a piece of the server's Dynmap (map.rulercraft.com) in an
article the way a figure goes in a report. Name a **Towny town** and it
centres on the town's home block, outlines its claims in the paper's colour
(or the style's: GirlieTown's maps come out in rose) and can add a plate of
the town's facts as the map records them — ruler, with their head; residents;
nation; founded. Named a site the server runs (`town: Africa_Quarry`), the
plate shows the site's mark where the head would go, what it is, what it
pays, who holds it and its terms, in the paper's voice, and the survey line
gives the nearest town's spawn and the walk, since a site is nobody's
spawn. Or give **x and z** to centre anywhere, with a town or without one. Zoom runs from *close* (about 150 blocks across) to *country*;
the clipping can be wide, square or a banner. Beneath it the figure sets the
coordinates as a survey reference and the way there as a player has it:
players have no `/tp`, only `/t spawn <town>`, so a town's figure offers
`/t spawn GirlieTown` with a *Copy* button (and says when the town's spawn
is private, for its residents alone), and a figure on coordinates names the
spawn of the town whose claims they fall in, or else the nearest public
spawn, and the walk from it — "/t spawn Oasis,
then 700 blocks east" (`src/maps/spawn.ts`, shared with the live map's
panels) — then a quiet link to the live map at the same spot.

The clipping itself is a JPEG from `/mapclip` (`src/app/(frontend)/mapclip`),
stitched on demand from Dynmap's tiles by `src/lib/dynmap.ts` and cached at
the CDN, so the map server sees about one request per clipping a day. Saving
never waits on it: the block checks only that it was given a town name or a
pair of coordinates. A town the map doesn't know, or a map that isn't
answering, is said in the figure's frame; a broken image never appears. When
the map answers nothing at all, `/mapclip` says so (a 503, uncached) rather
than hand out bare ground that would pass for sea.

The block has two more settings, which tie it to [Azeegle Maps](#azeegle-maps):

- **Map view.** Choose a view by its title and the block shows that view
  instead of a clipping: the frame its author set, the layers they chose
  (towns, places, roads, events) and the highlights they drew. The clipping
  fields step aside. Under the field, *Draw a new view on Azeegle Maps ↗*
  opens the map (`/maps?draw=view`), and once a view is chosen *Edit this
  view ↗* opens it there (`src/components/admin/MapViewLink.tsx`).
- **Let readers move the map.** Off, the figure is a still picture, quickest
  to load and drawn without any map library: the clipping from `/mapclip`
  (which takes a `span` in blocks for a view's exact frame) under an SVG
  overlay of the layers and highlights, drawn by the same components as the
  live map. On, the live map fades in over the still once the reader scrolls
  near, starting from the same frame, with buttons to zoom and to come back
  to the frame; the mouse wheel doesn't catch the page. A town or
  coordinate block can be interactive too, showing the nation's layers
  around it; the town's outlined claims and the pin stay, as the clipping
  drew them, while the reader moves the map.

Either way the figure carries a small **Azeegle Maps** mark in its corner
that opens `/maps` at the same spot — with the view's highlights, when it
shows one — and the survey line links Azeegle Maps beside the Rulercraft map.
A view since deleted is said in the frame, and while the Rulercraft map is
down the layers still show over a plain ground, with a small plate in the
frame's corner saying so in the paper's own voice (Cherry Blossom in hers).

The `skin` block is a portrait of a player: their skin in an interactive
viewer ([skinview3d](https://github.com/bs-community/skinview3d), the one
NameMC uses), turnable by hand, breathing, walking or waving, beside their
name, a caption and a link to their NameMC page. The texture comes from
mc-heads.net, which serves raw skins with CORS headers; the same service
draws the still render shown until the viewer has loaded, and kept wherever
WebGL is missing. The viewer is loaded only in the browser, only when the
figure nears the viewport, and stops drawing while it's off screen; a reader
who asks their device for less motion gets the still pose, which they can
still turn. Both blocks are open to every writer.

### Azeegle

Azeegle is the megacorp of Azania's lore, and the site's front page (`/`) is
its home: Azeegle Maps, Azeegle Gov with the Azania Gazette it runs, and the
other papers with their latest three articles each. The page is made at most
every half hour, or when something is published, from two light reads
(`src/lib/azeegle.ts`), and is static in between; its map of the towns is
drawn from the world statistics' land, so it asks nothing of the Rulercraft
map.

- **The brand** is in `src/components/azeegle`. `<AzeegleWordmark />` is the
  name, and `<AzeegleWordmark product="Gov" />` the name of a branch or a
  product: any word, in the brand's own alphabet (`letters.ts`), so a new
  one needs no drawing. The pages and the link previews draw the same lines
  (`mark.ts`). Its colours are `--color-azeegle-*` in `globals.css`, its
  face Fredoka (`font-azeegle`). The tab's icon and the front page's preview
  are files in `public/azeegle/`; redraw `card.png` if the top of the page
  changes. The papers keep the crest's icon, but for the Times, whose own is
  its blackletter T (`src/components/times/mark.ts`).
- **What is its own:** the maps, and The Azanian Times, which says so in its
  masthead and footer and under any story that names Azeegle
  (`src/components/times/OwnerNote.tsx`). The Gazette is the Government's,
  powered by Azeegle Gov, and International its members', powered by
  Azeegle: each says so once, in its footer.
- **The stand** carries the papers whose design has a dress in
  `Newsstand.tsx`. A paper Azeegle wouldn't sell is left out by leaving its
  design out.
- **One window isn't watching.** While a top-level context with the
  Underground design exists, listed or not, a window in the picture
  (`Nobody.tsx`) has nobody at it and is a link to the first of them; the
  page says nothing about it, and without one every window watches.
- **What the front page never does:** ask for a password or anything about
  the visitor, look like another company's page, or joke about a player. The
  sign-in page isn't dressed as Azeegle's, on purpose: a made-up company's
  sign-in is what phishing looks like. The footer says that the company is
  fictional; keep that line.

### Azeegle Business

`/business` is the register of companies, for the roleplay alone: what each
trades, where it's at home, who owns it (players, or other companies), who
works there, and its shops on Azeegle Maps. Nothing is bought or sold on it
and a share has no price: the server has its own trading.

- **Who.** Anyone with a player on their account, from any nation, founds one
  at `/business/desk`. It's registered there and then, with them as its owner,
  and public. Its **keeper** (the account that founded it, or was handed it)
  changes what it says; its name, or whether it's there at all, only on its
  first day. A keeper can't take off the last owner. Names that would pass for
  Azeegle's or the Government's are the admins' to give. Admins see at their
  desk whose each company is, and can strike one with a reason, which hides
  it, its keeper's page of it included. One account founds at most three a day
  and keeps at most ten. **Editors** are players like any other here: they
  change only the companies they keep, can't strike one, and can't put
  another's name on a shop or a paper.
- **Nobody is named without their word.** A player or a company named as an
  owner, and a player named as working there, shows once they've agreed at
  their own desk; an admin may agree for a player who has no account (Companies →
  Company ties → *Agreed*). Changing what's said of them asks them again, and
  they may leave at any time. A company never comes to own itself, through
  however many others, and no more than 100% is shared out.
- **On the map.** A place may list what it sells (its **wares**), made up as
  much as it likes, each with a **Chest shop** flag when a chest shop there
  sells it in the game. There are no prices: nobody would keep them right. It
  may also belong to a company. Whoever may change the place sets both, and
  only a company's keeper puts its name on one. That says whose shop it is; a
  company **owns** a place by the word of the town's mayor (*Who draws*,
  below). A foreign paper may belong to one in the same way as a shop (Azeegle
  News, above). The search finds an item or a
  company. The Rulercraft map says nothing of chest shops, so the flag is a
  player's word.
- **Its tours.** A company puts stamp books together for Azeegle Pass at its
  desk (`src/lib/companyBooks.ts`): three to twenty places of the map, picked
  up at one of them or at a place of its own, a draft until it's given out.
  They stand on its page. Closed,
  it gives none out; struck, or a book taken down by an admin (Azeegle Business →
  Stamp books), nobody sees it. See *Azeegle Pass* below.
- **Azeegle's own** (`src/business/azeegle.ts`, written down by migrations):
  Azeegle Holding, which owns Azeegle Maps, Azeegle News, The Azanian Times
  and Azeegle GovSec. Whatever Azeegle runs under a name of its own is a
  company of its own, all of it the Holding's. No account keeps them, and
  nobody is named as the Holding's owner until an admin says so.
- **Where it is.** The rules: `src/business/rules.ts`; every change:
  `src/lib/business.ts`, through `/business/act`; the pages' reads:
  `src/lib/businessPages.ts`; the look: `src/components/business`. Players
  write only through `/business/act`: Payload's own API and the admin are the
  admins'. On Postgres every change to the register takes one lock, so two at
  once can't get past a rule. `pnpm test:business`, also on a Postgres of your
  own.
- **What it costs.** The register's pages are static, made again only when
  something in them changes and at most every six hours; the desk and each
  change are a function call. Nothing runs without a visitor. The map's pages
  read the companies in one more small query as they're made.

### Azeegle Maps

Azeegle Maps (`/maps`), Azania Maps until December 2026, is the site's own map, on top of the Rulercraft map's
pictures: a full-screen map in the Gazette's hand, with a panel beside it (a
sheet drawn up over it on a phone) that holds whatever is open.

**Whose map it is.** It's for any player of the server, so it opens on
whoever's looking (`viewer.ts`, `panels/Front.tsx`): a visitor on the whole
world, with *The world at a glance* (who's on, the sieges, the largest
nations, Azania one of them); a signed-in player of another nation on that
nation, softly lit in its colour, with its sieges, people, allies and towns
first; an Azanian, or staff, on Azania's heartland and *Azania at a glance*.
The pages are cached and the same for everyone, so this is worked out in the
browser from what it has fetched anyway: the player names on the account
(`/session`) against the residents in `/maps/world.json`. The browser
remembers the answer (`az-maps-home` in its storage), so the next visit opens
there at once; the first flies there, once, and only if the map hasn't been
touched. An address that names a spot or a page always wins.
`/maps/nation/azania` is Azania's own front for everyone. For anyone but an
Azanian, Azania's towns are named from the same zoom as other nations', and
its diplomacy is called Azania's and stays off until it's opened.

On a wide screen it's laid out as a guide's map is. While nothing is open
the panel is folded to a strip down the left, the name of whose front it is set
along it, so the world has the room; a press on the strip unfolds that front, and a
click on the map folds it again. Opening anything unfolds the panel (the war
view, the diplomacy layer, drawing and an article's highlights keep it
open), and as it folds and unfolds the world stays where it is on the screen
(`leaflet/canvas.tsx` pans by as much as the map's box moved). Unfolded, it
runs down the left with its right corners rounded, the map showing on past
them; the search floats over the panel's head (over the map beside the strip
when folded), and a page's header photo runs up under it to the very top. The map's name and who is signed in (their name opens their
account, `/account`) sit on a veil at the top right; the controls stand in a
column at the bottom right, their menus opening to the left (`PopoverSide` in
`ui/chrome.tsx`). There is no way-back button: a click on the map itself
closes what's open (`onClear` in `MapScene.tsx`, held back a moment so a
mark's own opening or a double click's zoom wins), as Escape does. On a phone
the name and search float over the map's top, the controls under them, and
the sheet holds the panel; the controls' menus open over the sheet, within
what the window shows, the keyboard up or not (`seat` in `ui/chrome.tsx`). Scrollbars are thin, without arrows, and show only
while the pointer is over what scrolls (`maps.css`).

- Azania's **towns**, read from Towny: their claims, names and facts; and the **sites** the server runs and the nation holds (see *Server sites* below).
- **What a click opens** (`src/maps/press.ts`, `layers/PressLayer.tsx`;
  `pnpm test:map-press`). Marks and names, never the land: a town opens by
  its name or its mark (a lozenge, a dot, a speck), an outpost by its own,
  a site, a trading outpost, an event, a siege the same, and a click on a
  town's claims is a click on the ground, in Azania and abroad. Every mark
  answers 32 px across to a mouse and 44 to a finger, however small it's
  drawn, and a name a few px round itself; in a crowd the nearest has it,
  not the one drawn last. Close in, a building's outline opens its place,
  under the roads. Two exceptions. Far out, where only nations are named
  (`NATIONS_BELOW`), a nation's land opens the nation, Azania's too, and a
  mark over it must be all but pressed; the war view does so at any zoom, a
  press there choosing the nation it looks at. And a right click or a long press
  anywhere says whose land it is, with a link: the way to a town from deep
  inside it, its name off the page.
- **Places** with a category and icon (cafés, town halls, ports, …), optionally with a building outline. The outline is drawn in its category's colour, or in one chosen for it in the place's editor (*Area colour*: white, yellow, orange, red, pink, purple, blue, teal, green or black; `AREA_COLOURS` in `src/maps/palette.ts`), for a building that doesn't show where it stands, over a pale casing that keeps any of them clear of the ground.
- **Which places show** (`src/maps/crowd.ts`; `pnpm test:crowd`): no pin lies on another, and none are counted into bubbles. Where two would overlap, the lower-ranked waits until there's room. Rank is what the place is (what people find their way by, a town hall, a station, a landmark, first; homes, farms and sheds last), then its photos, its description, its building drawn, then the older. It goes by the zoom alone, never by the page's edges, so panning swaps nothing, and each place has one zoom it shows from, so zooming in only adds. Further out than −2.5 there are none; from 2 in every place shows, and those on the same block, which would never part, stand in a ring about it, each tied to its spot. The place open always shows, and so does the one a map view's highlight is about (the nearest to a pin, to words or to an arrow's head, the foremost in an area); what they cover gives way, as pins do to another place's event. A building's outline shows and opens its place from 1 in, its pin shown yet or not. The live map, an article's still and embed and the maps' link cards all go by it.
- A place also has its **hours** (*Open*: a line in its own words, "Most evenings"), and may have an **owner**, whoever's place it is by the word of the town's mayor (see *Who draws* below).
- **Reviews** of a place (`src/maps/reviews.ts`, `src/lib/reviews.ts`, `panels/Reviews.tsx` to read and answer, `panels/ReviewWriting.tsx` and `components/pass/Visit.tsx` to write): one to five stars and up to 300 characters, about what it offers and how the visit went, not the build. One a player a place, by any player of any nation, but not by its owner or whoever keeps its company, and never of a residence or a district. **A visit** comes first, and it's the same one that stamps the pass (see *Azeegle Pass* below): "I'm here" puts the stamp in at once and begins a minute at the place (within its outline or 4 blocks of it, or 30 of its pin), seen by the server's own two looks at the live map, at the press and when the minute is up; what it saw first goes to the browser and back, signed, so nothing is kept of a stay that isn't finished, and leaving early costs nothing but the review. A stay is good for a week; someone who has the stamp already presses "I'm here" again to stay. It never asks GovSec's record of positions, which would give that away. A review is **signed** one of three ways, chosen in the form: with the player's own name, with a nickname (any but another player's or one that passes for Azeegle's) or with nothing ("A visitor"). A nickname is a name to sign with, not a promise of anonymity. One signed with the player's own name says so to readers, and the name leads to their pass if they show it. Readers see the name and the month, no closer, since the live map shows who was where when. **The place answers**: whoever runs it (its owner, whoever keeps its company, an admin for Azeegle's own) answers each review once, up to 300 characters, shown under the review in the place's name, and may change it or take it back. **Only admins** see who wrote a review, under Azeegle Maps → *Reviews*, and take it or its answer down there (its writer then can't change it or write another there); *Kept from the map* on an account stops it reviewing, though it still stamps. The average shows from three ratings on. At places of Azeegle's own companies the words stay as written and the stars come out as five. **What it costs:** reading is one small query as a place's page is made, no request of its own; a review is some three function calls (the press that also stamps, the look when the minute is up, the saving; one more to open the form later) and that one page made again; an answer is one. `pnpm test:reviews`, also on a Postgres of your own.
- **Photos** of a place, up to six, the first its lead (`photos` on the place: media, images only). Whoever may change the place, and may add photos (see *Who draws* below), adds them in its editor (`src/components/maps/editor/PhotosField.tsx`), from the file picker (a phone offers its camera roll and its camera) or dropped onto the field. Each is scaled down in the browser as it's picked (`editor/scale.ts`): drawn once on a canvas 1,920 pixels on its long side at most and saved as a JPEG at 0.85, so a phone's photo of seven megabytes is sent as some four hundred kilobytes, well inside a function's 4.5 MB a request and the server's own 4 MB for a photo from the map (`src/collections/Media.ts`), and without whatever the camera wrote into the file. Each needs its description (the media's alt text) before the place can be saved. Nothing is sent until then: on saving, the new photos go up one at a time with their descriptions, and then the place is saved with them all in their order, so a photo picked and taken off again, or a form abandoned, leaves nothing in Media. A photo that fails says why on its own row and stops the save; those sent before it stay sent, so trying again sends only the rest (only a form abandoned at that point leaves a photo in Media that no place shows, for staff to tidy). A photo taken off a place is unlinked, not deleted; a saved photo's description is changed in the admin. The rows move earlier and later, and come off, with buttons that keep the keyboard on the row. The place's page (`panels/Photos.tsx`) shows the lead alone, edge to edge, as a guide's card does: above the name in the sidebar, under it on a phone (so the half-open sheet still says what the place is), with how many there are in a corner, and nothing at all for a place without. It is a plain `<img>` of the copies Media makes on upload, the 480- or 960-pixel one as the screen asks (`srcset`), never through Next's image optimiser, whose allowance on the free plan is small. Pressed, it opens all of them as a slideshow over the whole map, each the original: arrow keys and a swipe go through them, Escape, the cross or a press beside the photo closes it, the keyboard stays inside while it's open and goes back to the photo that opened it, and the description is its caption. A place's row in a town's list carries its lead photo, small. `pnpm test:photos`.
- **Photos** of a town, a held site and the nation itself, the same way: up to six, the first heading the page (`photos` on the town; for the nation, on Settings → Azeegle Maps, shown at the head of the map's front, "Azania at a glance"). The page shows them as a place's: the lead alone, edge to edge, above the name in the sidebar and under it on a phone, with the slideshow behind it (`panels/Photos.tsx` → `HeaderPhotos`). They are changed from the page itself, by those who may: *Edit photos* in the lead's bottom corner (its top runs under the search), or, while there are none, *Add photos* where the lead would be. Either opens a small editor in the panel (`editor/PhotosForm.tsx`) with the place's own photo field, which sends the new photos on saving and then sets the town's or the nation's, in their order; the page shows them at once, ahead of its cached copy, which is regenerated meanwhile. A town's photos are for whoever may draw in it: its mayors, its residents of the town rank, the nation rank and up, and staff. Its description stays its mayors' and staff's. The nation's are for staff and the nation rank and up, and the rest of its settings stay the admins'. The server says so itself (see *Who draws* below), and the sync from Towny never touches either. They come with the rest of the nation, in the one read of the media `getMapData` makes for the places' photos, so no visitor's page does more work. The war view's sidebar is its own and has none; the diplomacy layer changes only the map, and the pages beside it keep theirs.
- **Photos abroad**: a town of another nation (or of none, or a site another nation holds) and another nation have photos at the head of their pages too, the same header, slideshow and editor (`owner` `abroad-town`, by Towny id, and `abroad-nation`, by name, in `src/maps/photos.ts`). They aren't in the database otherwise, so the photos are kept on their own (**Abroad photos**, `abroad-photos`, `src/collections/maps/AbroadPhotos.ts`): one row for each town or nation that has any, made with its first photos and deleted with its last (a town's **description** is kept in the same row, `about`, so a row that has one stays), unique on its `kind` (`town` or `nation`) and `key`. A town's key is its Towny id, which survives renames; a nation's is its name as the map spells it, matched in any case and with spaces or underscores alike, as the diplomacy matches nations (`abroadPhotoKey` → `nationKey`). Nothing in a row is read from the world, and the sync never touches it. The photos are for **the town's residents, or for a nation the residents of any of its towns**, as the Rulercraft map lists them, by their account's Java or Bedrock name in any case, whatever their rank; and for the world rank and staff, anywhere abroad (`mayPictureAbroad`; see *Who draws* below). A town the map gives no Towny id has none, nor do the server's trading outposts and landmarks. The pages read their photos as they render (`getAbroadPhotos` in `src/lib/maps.ts`: one small query, finding no row for most), so they're cached with the page and cost a visitor nothing; `getMapData`, which every page carries, doesn't grow. The page drawn in the browser before the page itself arrives has no header yet (`photos` undefined); it lands with the page. After a save only that page is regenerated: the map names it to `/maps/revalidate` (`{ abroad: owner }`), which checks the same rule and regenerates that one path. `pnpm test:photos`.
- Named **roads**, railways and waterways, straight from point to point or curved smoothly through them, drawn like a road map: casings under translucent fills (a wash the build shows through, thinner the closer you come), widths by zoom, the name along the line once it fits.
- **Junctions**: where two roads meet they share a node, a point both have among their own (`src/maps/junctions.ts`). A street drawn across or onto another takes a point there, and on saving the other road takes the same one (the Roads hooks: a point within a block of a road is set on it, on its node when one is within three); a node dragged takes the other road's point along, where the drawer may change that road. Crossings within one network (roads, railways, waterways) are junctions by default; one turned off, or a road across a canal, is a bridge, the higher class passing over. Nothing but the shared points marks a junction, so a route planner could later read the network from them. While a road is drawn, the editor marks each crossing with the other roads on the map, the two roads' lines through a small disc: a node where they will be joined, the one passing over hopping the other where they won't, and a click or a tap on the mark makes it the other (a crossing at a point the road has already is a junction as long as the point stays); the map draws a bridge as the road passing over on a deck whose shaded edges cut across the road below. `pnpm test:junctions`.
- **Lanes**, optional: a road's cross-section as built (`src/maps/lanes.ts`), the parts across it from left to right looking along it the way it was drawn: lanes (each with its own direction, with the road, against it or both, so the side traffic keeps to is set per road by its lanes), lines between them (dashed or solid), strips of grass or paving (a median between the lanes, a verge between the road and a pavement) and pavements, in blocks, the drawn line always down the middle of the lanes (pavements and verges outside them not counted), so a part widened grows the road both ways (Hauptallee's line lies on its median). Roads without one are drawn by their class. Towns build their streets differently, so each road keeps its own, and the editor offers a town's own cross-sections first, taken from its roads (`lanesInUse`). The lines a part runs along are worked out beside the road's course, cut across the inside of a bend tighter than the road is wide, as a kerb would run. A road's lanes can change along it (`changes`: from so many blocks along the course, over so many, to another cross-section; positions, not points, so a node shared at a junction moves nothing): each part is followed through the changes (`tracksOf`), narrowing or widening over each, one gone narrowing to nothing and one new opening from nothing, so a median tapers out while a centre line comes in, and `lanesAt` gives the cross-section at any spot. Each lane is a path of its own, too (`lanePathsOf`: its middle, its direction, where along the road it runs), and a road can end on one rather than on the other road's line: an end put down on a lane is set on its middle (`snapToRoads` → `onLane`), so a slip road leaves the outer lane, a ramp joins it, a turn reaches the far lane across a median. Nothing is kept but the point (`laneEndsOf` finds them); when the road changes, the ends on its lanes follow them, as many lanes in from their side as before (`followLaneEnds`, in the Roads hooks), and a crossing of the two roads' lines at such a meeting is no junction or bridge. Where a road leaves a lane, `laneMouth` gives what's cut: the stem's lanes are drawn only beyond the edge of the lane it leaves, its kerbs beyond the road's kerb, its pavements beyond the road's outer edge, and every part of the road between that lane and the stem (its pavement, kerb and edge, lanes and median crossed to reach an inner or far lane) opens where the stem's carriageway passes. Changes run as S-curves, eased in and out. Where a road ends on another between that one's ends (a T, `teesOf`), the ground beyond the other's near edge, along its curve (`beyondEdge`, a band following the bend), is what the end of the first is cut by. On the map (`src/components/maps/layers/RoadsLayer.tsx`) a road with lanes is drawn by its class far out and, once its carriageway would be wider on the page than its class draws it (and no further out than a block a pixel), at its true width: each part an area along the course (`laneAreas`), lanes in the class's fill, the lines between them dashed or solid, strips of grass or paving and pavements in their own colours (`LANE_PAINT`), a kerb where the road meets a verge or a pavement, and chevrons along each lane the way it runs; all inside the same wash, so the build shows through and the drawn lanes lie on the real ones, and a divided road a little further out reads as twin carriageways about its median. Where the lanes change, the parts taper as the areas give them, and lines, chevrons and kerbs run only where their part is there (`runs`, `kerbs`). A road at true width that's the stem of a T is clipped at the through road's near edge (its kerb where that road is at true width, else half its drawn width), along the curve, with an SVG clip path on each of its paths; where the through road has a pavement or a verge beyond the kerb, the clipped stem is drawn once more over the fills about the T, so its lanes cross the pavement to the kerb instead of vanishing under it. A plain crossing is left alone. Where a road ends on another's lane and that road is at true width, the two are cut to meet by `laneMouth`'s rings, each a clip path on the paths it cuts (the stem's lanes, lines and medians at one depth, its kerbs at another, its pavements and verges at a third; the road left part by part, its pavement, kerb and edge opened where the stem's carriageway passes, and any lane or median crossed on the way to an inner or far lane), chained where a road is cut by several (a slip road leaving one road's lane and ending on another's, or in a T; a road with several slip roads off one side), so they compose with the T clips and with each other; a stem drawn by its class is cut the same, its fill to the lane's edge and its casing to the kerb, and where the road left isn't at true width nothing special is drawn. The road's outer edge opens over the stem's whole width, so the stem's pavement runs into the road's with no line between. A bridge it passes over takes a deck as wide as it is there. The geometry is worked out once per road, in blocks, and only projected per render; the Ts and the bridges once per set of roads. The editor's **Lanes** section (`src/components/maps/editor/LanesEditor.tsx`), quiet until wanted, offers the town's own cross-sections by example ("as Löwenzahnweg"), then the presets with the side traffic keeps to and the pavements to add; the chosen one is shaped on a strip drawn to scale (`src/components/maps/ui/LanesStrip.tsx`): a part pressed to pick it, its width by the half block, a lane's direction, a line's style, a strip's surface, parts added and taken away, about the drawn line held in the strip's middle. A change along the road is added with one tool (at the picked point, or where there's most room, `roomForChange`), or from the picked point's chip ("Lanes change here"); the changes then show on a ribbon over the strip, the road unrolled (`src/components/maps/editor/ChangesRibbon.tsx`): a change pressed is the cross-section the strip shapes (the editor keeps which as `section`), dragged it slides along the road, its far tick dragged sets how far it runs, and the arrow keys do the same; the start's dot goes back to the start's. The same marks lie across the road on the map (`editor/Tools.tsx`), a bar where each change begins and a dashed one where it's run, draggable there too, and the draft shows its tapers at true width as it's edited. Turning the road about turns its lanes with it (`reversedLanes`). An end of the draft lying on another road's lane, or another road's end on the draft's, is marked on the map under its handle (`LaneEndMark`: the lane through the disc as a band, the road ending on it from the centre out), with nothing to toggle, since it's a lane end because the end lies on the lane; the line how-to says so. The road's page draws the strip with its parts labelled right under it where they lie, each part's width in blocks and its name ("2 lanes", "median", "pavement"), the words (`describeLanes`) kept as the figure's name for a screen reader; where the lanes change along the road, a read-only ribbon of the road unrolled says where, and each change has its own labelled strip after it, with what the road narrows or widens to (`describeChanges`) as its name; its "Meets" names the roads met at a lane too, and which lane (`laneEndWords`: "Hauptallee (at its outer right lane)" on the slip road's page, "Abfahrt (at the outer right lane)" on Hauptallee's). `pnpm test:lanes`.
- **Azeegle Pass** (`src/pass/pass.ts`, `src/lib/pass.ts`, `components/pass/`, pages under `/pass`): a passport of places for anyone with an account and a confirmed player. Standing at a place in the game, they press "I'm here" on its page (`Visit.tsx`): the server reads the live map once, as they press, and keeps the place and the day (Stamps, one per place and account), never the time or where they stood; homes have no stamp. **One visit**: the same press begins the minute a review asks for (see *Reviews* above), so a place's page has one section for both, and the pass shows its holder, and nobody else, the stars they gave under each stamp, or until when a review can still be written (`Pass.reviews`; the browser's copy follows each change, `own.ts` → `noteReview`). A district has a stamp and no reviews; someone at their own place gets the stamp alone. **Events** have a stamp too (`EventStamp.tsx` on the event's page), only to be had there while it's on, from half an hour before to half an hour after: before that the page shows its outline and when it comes out, afterwards how many took it home. It's drawn as none of the places' shapes, a burst with the day on a band across it, and the pass keeps the events on pages of their own beside the books. Only its holder reads a pass, admins included in nobody else (`src/collections/Stamps.ts`), until they show it: `/pass/<player>` then gives the places and events by the month, numbered afresh so the stamps' own numbers don't tell the day. A stamp's look is code (`src/pass/look.ts`, `components/pass/Stamp.tsx`): its shape from the kind of place, its ink from the town. **Stamp books** (`src/pass/books.ts`, `src/lib/books.ts`, `src/collections/Books.ts`): a run of places to collect the stamps of. None comes of itself: each is one somebody made at the desk (`/business/desk`, `src/lib/companyBooks.ts`), with a title, a cover (a colour and a sign), its places in order and the one where it's picked up. Azeegle Pass's own are put together by admins and belong to no company: three to sixty places, picked up anywhere on the map. A company's tours have three to twenty, picked up at one of them or at a place of its own, and there are five at a time. A book starts as a draft, which nobody else sees, or is given out at once; it can be withdrawn and given out again, and thrown away while nobody has it. A book is picked up by the same "I'm here" at a place that gives it out, and that press hands over every book given out there; the stamps they had already are in it from the start. Full, it's sealed for good with a number, 1 for the first pass ever to fill it; a place added later opens it again and takes no seal back. Putting a book down (`leave`) keeps its stamps; a sealed one leaves its bare number behind, on a row with no holder and no day (`letGo`), as a closed account's do, so no number is given out twice. A place's page says before the press what's given out there and, quietly, which other books it has a page in (`getBooksAt`, read as the page is made); someone who has the stamp and not the book is told, and presses again. The hand-over and the seal are drawn under the stamp as the press answers (`Visit.tsx` → `HandOver`), said for a screen reader, and still for anyone who asked for less motion. In the pass (`Book.tsx`) the books held are the tabs down its edge, each opening its places as spaces, filled or waiting, and under it is the shelf: the books held with how full and their seals, and the ones still to be found with where to ask, those with stamps already waiting first. Every stamp stays on the pass's own pages, in a book or not. A shown pass shows its books and seals by the month. Each book has a page of its own (`/pass/books/<key>`, `BookLeaf.tsx`, `BookCover.tsx`). The pass keeps of a book that they have it, the day it was picked up and the day it was full. `pnpm test:books`. Cost: one function call per press and one per opening of one's own pass; the pages are cached, the counts on a place's and an event's page come with the page, the time an event's stamp is out is the reader's own clock, and how far off the player is comes from the live feed, read by the browser (`where.tsx`), for an event only while its stamp is out. What the browser keeps of a pass goes when they sign out (`own.ts` → `forget`). To try it without the game, run with the war demo on and `MAPS_DEMO_STAND` naming a JSON file of `[{ "name", "x", "z" }]` (`src/lib/warDemo.ts`). `pnpm test:pass`.
- **Under construction** (`src/maps/works.ts`). A place just says so (Places → `underConstruction`; its owner may, too). A road, a railway or a river is finished bit by bit, so it keeps the stretches that are done (Roads → `built`: `[[from, to], …]` in blocks along its course, `[]` when none is yet, empty once it's finished, as nearly every road is). The map draws the whole planned course and fills in what's done, and a road whose last gap closes is finished by that alone (`settled`). A stretch lies on the ground, not on the line's points: when the course is redrawn, carried on or turned about, its ends stay where they were (`keptOnGround`, in the editor and again on save), and what's added isn't done yet. Drawn in the browser from data the map carries anyway, so it costs no function. One whose full length isn't decided yet says that instead of how much is left, and is never finished by itself (Roads → `openEnded`). `pnpm test:works`.
- **How wide a river is** (`src/maps/waters.ts`). A river or a canal can carry its width in blocks at spots along its course (Roads → `widths`: `[[at, blocks], …]`), eased from one spot to the next: one spot between built quays, more of them for banks that open out and draw in as natural ones do. Without any it's drawn by its class, as a stream. The spots lie on the ground like the stretches above, and the two go together: the dug stretches are water, the rest is a dry bed between its banks.
- **Where rivers meet** (`src/maps/confluence.ts`). Two rivers with widths that cross, or one that ends in another, are drawn as one surface: no banks across the mouth, the corners rounded. The ground where they overlap belongs to one of them, the river another runs into or the wider of two that cross, and shows what that one has there: water, or a bed still dry. The river being edited joins the others in the same way as it's drawn. The cuts are set on each path, not on a group of them: mid-zoom the paths are moved one by one, and only a cut of their own moves with them (`leaflet/steady.ts`).
- **Events** with a time and a place.
- **Map views**: framed pieces of the map with highlights drawn on them, which an article's Map block can show.
- Around it all, **the rest of the world**: every other nation and its towns, Azania's **diplomacy** with them and each nation's **reach** about its capital, and the **sieges** on the server (see *The world around Azania* below). None of it is kept in the database.

Everything is stored in block coordinates (`src/maps/geo.ts`), never pixels.
The categories, road kinds and highlight inks are defined in code
(`src/maps/registry.ts`), like the designs and styles; their icons, colours
and road styles in `src/maps/icons.tsx` and `src/maps/palette.ts`.

**Reading the map.** Leaflet draws it (`src/components/maps/leaflet`),
taught Dynmap's projection: zoom 0 is the tiles' own scale, two pixels a
block, and zooming closer scales the blocks up pixel for pixel. Tiles come
straight from the Rulercraft map (`leaflet/tiles.ts` → `tileUrl`; see
*Tiles* below), and are only ever asked for at Dynmap's own levels; a zoom in between scales the nearest, and the map zooms out two and
a half levels past the coarsest (to −7.5), where the whole world fits
beside the panel: down to −6 the level-5 tiles are drawn smaller, and past
that the world is one picture, the level-5 tiles drawn once into a canvas
and laid over the map in their place (`leaflet/sheet.ts`), since seven
hundred tiles on screen made a pan stutter. The map's JavaScript loads only
on `/maps` and in an interactive Map block, never with any other page, and
three.js loads only when someone means to open the globe (*The world as a globe*, below).

That picture also lies **under the tiles at every zoom**, so whatever they
haven't covered yet (the ground a pinch out opens around the view just
left, a slow tile) shows the world there, soft at first and sharpening as
the tiles arrive, never the bare backdrop. It stays under them at rest
too: at the zooms between Dynmap's levels the tiles are scaled by a
fraction, and hairline gaps open along their edges, which then show the
world's own colours rather than dark lines. Past −6 it is the map, so a
pinch back in from the whole world keeps it until the tiles arrive, where
the map used to go dark the moment it crossed −6. The
server makes the picture from the 684 level-5 tiles, half size, as one WebP
of some 170 KB (`/maps/sheet.webp`, kept at the CDN six hours and served stale
for a month while the Rulercraft map is down): one request where the browser
used to fetch the tiles themselves, 2.5 MB in 684 requests, three quarters
of all a visit to the map downloaded. It's fetched once: on the live map as
soon as its own first tiles are in and the browser is idle; at once when a
zoom starts or the map is past −6; and only then for a connection that asks
to save data, or in an article's map. While it's slow in coming (a deploy
empties the CDN, and the first visitor waits a few seconds while it's made)
or should it fail, the browser makes it from the tiles as before, nearest
the reader first, decoded off the main thread and drawn a batch at a time.
An echo's copy of the picture is made only when the view first comes near
that echo, so a session that stays close in holds one canvas, not three.
And when a zoom out ends, the tiles of the view just left stay until the
new level's tiles over them have arrived (`leaflet/tiles.ts`), so the place
the reader was looking at never goes soft.

The tiles come **a little ahead of the reader** (`leaflet/tiles.ts`):

- Through a pan, on phones too, every 200 ms rather than only once the
  finger lifts; with a ring of one tile beyond the page all round, and up
  to two more on the side a pan is heading. The ring waits until a level's
  tiles on the page are all in, so it never slows them.
- Through a pinch or the wheel, the sharper (or coarser) level the zoom has
  reached, once it has stayed there 150 ms: a pinch held sharpens before
  the fingers lift, and a quick one through three levels doesn't download
  the two it only passed.
- Before a flight to somewhere (a place, a view, "Centre here"), the
  destination's tiles, so they're in when it lands; none on the way. A
  flight always flies (`flyTo`, `fitBounds` in `leaflet/canvas.tsx`),
  in 0.6–1.4 s by how far it zooms, where Leaflet's own `fitBounds` jumps
  any zoom of four levels or more; one of a level and a half or more fades
  the claims and roads out on the way and back in once it lands, rather
  than stretch them over the page.
- Nothing ahead of time on a connection that asks to save data, or one the
  browser rates 2g or 3g.

The overlay (claims, roads, names) is drawn 60% of the page beyond each
edge, as far as Leaflet's renderer reaches, so a pan of up to that much
shows them before the map settles.

**Zooming is continuous.** Leaflet would scale the overlay like a picture
mid-zoom and redraw it only when the gesture ends, so names ballooned and
then snapped. The overlay is drawn as two SVGs (`leaflet/canvas.tsx`).
The ground (claims, roads, rings) is still scaled whole as a picture,
which the compositor does without painting it again, so its lines thicken
and thin with a pinch until the view settles. Names, pins and marks are
drawn over it, through `OnTop`, in a second SVG, and moved frame by frame
one by one (`leaflet/overlay.ts`, `leaflet/steady.ts`; the layers say what
holds steady in data attributes, `layers/projection.ts`): a name or a mark
is only shifted to where its point has gone, never scaled, so it keeps its
size and the browser never lays its text out again mid-gesture, which it
does for any text under a group whose scale changes, however that's undone
below. The few other shapes there (a siege's line, the seams) are scaled
with the ground. Only those few things are painted again each frame:
drawn as one SVG, a pinch repainted every claim and road each frame. A button or key zoom
follows the tiles' own CSS transition exactly. A gesture held still for
150 ms draws the overlay again for the view as it stands. Whenever the
marks are drawn again — the view settled or held still, a layer toggled, a
place chosen, the world arriving — the names hand over rather than swap
(`leaflet/names.ts`): a name still there glides to its new spot, one gone
fades out where it stood, one new fades in, and a fade cut short by a quick
second settle finishes from where it got to. Where a name stands is
computed from its point and its box, never measured, so the first frame
after a redraw shows every name exactly where the last one did. Nothing
cuts across the seam: a re-basing re-keys every name but keeps its
element, and the names stay put. Text set along a road never glides, which
would lift it off the road; a road's name that moves along its road fades
out and in instead, and so does a nation reach's, when its ring is cut anew
for a view that moved and the name takes another stretch of it. Sizes
that step with the zoom (a name's 11, 12 or 13 px) still change when the
view settles. Readers who ask for less motion get the plain swap, and so
does the map under the globe's veil. The places' pins are handed over the
same way, and mid-gesture each fades out or in as the zoom passes the one
it shows from (`data-az-from`): those that come within a level or so are
drawn ahead, hidden.

Far out, where a zoom carries the nations' names together and apart, the
names at a point are placed again every frame of a gesture as well
(`leaflet/placing.ts`), by the plan's own pecking order and with a little
hysteresis, so that nothing twitches: a name blocked for a while steps
aside to another of its spots or gives way, one whose zoom has come comes
in, Azania's names before the world's, and a better name may send a worse
one away, which fades out as the better fades in; a name the plan found no
room for is kept in reserve, drawn hidden, so a zoom out from where no
nation is named still brings them in on the way. Every change waits a
moment after the last, and a name must have been free of its neighbours a
while before it comes in. The passes run while the view is at or beyond
−5.75, the scale of the world, where only the greatest nations are named
and their names jump most; nearer in (where a phone's pinch ran a third
slower with them), and for the places, the events and text along a road
or a reach's ring, the names wait for the settle. When the view settles the plan's word is final,
and each name hands over from exactly where the pass left it. A pass that
runs long twice stops until the next settle, and readers who ask for less
motion see each name switch to its new state, with the same waits.

The live map repeats the world east and west, so a pan never runs out of
map (`src/maps/source.ts` holds the sheet's extent: x from −36,864 to
36,864, the level-5 tiles' columns −18 to 17, and z from −18,432 to
18,432, pole to pole; past the poles is void, which Dynmap paints black in
its coarser tiles, and the tile cache and the world picture leave it out,
so the map just ends there). The world doesn't wrap in
the game — nobody walks west out of one edge into the other — and the map
says so without a word, since that is a thing to see rather than read:
every edge is marked by a **seam**, a dashed hairline of half-black
(`layers/WorldEdge.tsx`). Past it lies an **echo**, the world repeated,
and to a reader the two are one map: an echo is drawn the same, with the
same towns, names, sieges and players' heads, and answers the same. The
pointer lights up a nation there, a click opens the place, the player or
the town whose mark or name was clicked, a click on the ground closes
what's open, a right click asks about the spot, always by its real
coordinates; and what's opened is
looked at, and its card stands, on the side it was clicked
(`leaflet/copies.ts`), since anything the map goes to it goes to the short
way, over a seam if that's nearer. The editing tools draw on either side
too, and only one thing drawn across a seam is refused, with the reason
beside the click (*Editing a line*, below); a view's frame over an echo is
saved over the real world. The address in the query always names the real
spot. An article's embedded map stays bounded.

The reader is always **home**, though: the moment the view's centre
crosses a seam — when most of the page is on an echo — the copy under
them becomes the real one and the one they came from its echo, so a pan
east can go on for ever with the echoes only ever at the edges of the
page (`leaflet/home.ts`). Nothing on the page moves for it. Rather than
panning back a world, the map's own pixel origin is shifted by exactly a
world's width, so the same spot on the page now means the same spot a
world over; every tile is re-keyed to the column it now stands for
(`leaflet/tiles.ts`), the picture there being the same, so no tile is
asked for, not even of the browser's cache; the heads, the cards, the
sheets and the overlay are told to stand again where they are; and the
overlay is drawn again, the same. The address names the same spot, the
heads keep gliding, and a drag or a fling under way carries on, since it
only moves the map's pane; the re-basing happens mid-pan, where the seam
is crossed, and otherwise when the map settles after a zoom, a key or a
jump. A little slack past each seam keeps a centre that sits right on one
from flipping to and fro, and the map is never re-based while a tool's
drag or a pen stroke is in progress.
The layers themselves are plain SVG (`src/components/maps/layers`), drawn
through one projection interface, so the same components draw the live map
in the browser and a block's still picture on the server. They are
re-rendered only when the map settles after a move; during a drag, a pinch
or a zoom the overlay is moved and scaled by Leaflet alone, and a transform
carries what's already drawn into place until the fresh render lands.

- **Zooming.** The wheel is handled by the map itself rather than Leaflet:
  a trackpad's two-finger scroll zooms in proportion to how far you scroll,
  easing around the pointer as you go; a click-wheel mouse zooms half a
  level a notch; a trackpad pinch (which browsers send as a wheel with Ctrl
  held) zooms at its own ratio. Safari sends a trackpad pinch as gesture
  events of its own instead, and would otherwise magnify the whole page
  (or, pinching out, show its tabs): the map takes those too, zooming by
  the pinch's scale about the pointer, at the same ratio; a pinch on a
  touchscreen stays Leaflet's, and should a browser send one pinch both
  ways, it still zooms once. The ratios are at the top of
  `leaflet/canvas.tsx`, with the zoom's floor and ceiling, which the wheel
  and the buttons both keep to. In an article's embedded map the wheel and
  the pinch are left to the page, so scrolling past it never catches.
- **Names.** Where every name goes is planned in one pass before anything
  is drawn (`layers/labels.ts`): an article's highlights outrank the map's
  own names, no name ever covers a pin or a mark, and towns, roads, places
  and events then take free spots in that order, each with alternatives (a
  road's name slides along it, a place's goes right, left, below or above).
  Inside a town its name moves to the top edge of its claim and fades;
  closer still it's left off, since the panel names it.

- **Addresses.** `/maps/town/<slug>`, `/maps/place/<id>`, `/maps/road/<id>`
  and `/maps/event/<id>` open the thing with its panel: a town's photos at
  its head, its Towny facts
  with the ruler's head, its mayor's lines, growth charts from the census,
  its places and events and the articles about it; a held site's photos,
  what it is
  and pays (said once, in the head), its terms said kindly with the map's
  own words folded under them, the nearest
  town's spawn with the walk, its places, events and articles — no ruler's
  head, residents or growth, since its ruler is a bot and nobody lives
  there; a place's category,
  description, photos and events; a road's class and length; an event's time in the
  reader's own time zone, its host and, as a row of its own, its place. What
  a town's or a site's page has nothing of yet (a description, places,
  events, clippings) is one quiet line at its foot, not a sentence under
  each empty section; those who may write and draw there find the ways in
  beside it. A town's panel
  lists its **outposts** and any **detached** claims (see *Outposts* below),
  each with *Show on map*; *Fit to town* fits the town itself. `/maps/abroad/<slug>`
  and `/maps/nation/<slug>` open a town of another nation (or of none), or
  one of the server's trading outposts and landmarks, and another nation
  (see *The world around Azania*). A town's panel, Azania's or abroad, says
  its **bank** among its facts and its mayor's own **purse** beside the
  ruler, as the Rulercraft map gives them (`bank` and `rulerBalance` on each
  town of `/maps/world.json`; Azania's own towns are in it too, by Towny id,
  so their panels read the figure in the browser once the world has come);
  a nation's panel sums its towns' banks. Nobody else's balance is on the
  map. These pages are
  rendered on the server and cached for everyone alike, a quarter of an
  hour at a time (and regenerated at once after someone draws, or the
  watch sees Azania's towns change), so links unfurl and search engines
  read them; the visitor's own drawing rights are fetched in the browser
  (`/session`, which answers a visitor who isn't signed in without starting
  Payload or waking the database). The map's own spot travels in the query —
  `?at=<x>,<z>,<zoom>`, `&layers=towns,roads`, `&view=<id>` for an article's
  view with its highlights — written as the map moves, so any address can
  be shared. `layers` also names the layers that aren't the nation's own
  data (`EXTRA_LAYERS` in `src/maps/url.ts`): `players` and `world`, on
  unless the address lists layers without them, and `diplomacy` and `war`
  (the war view, below), off unless listed; an old link's `reach` is ignored. (Old links with `&map=biomes` still open;
  the biome map is no longer drawn.) Every page of Azania's own has its own
  link-preview card, a clipping of the map with the thing on it (see
  [Link previews](#link-previews)); the pages abroad have the site's plain
  card for now.
- **Outposts.** Towny keeps a town to one piece of connected chunks about
  its home block, with, usually, one outpost: claims anywhere, with a spawn
  of their own for the town's residents (`/t outpost`). The Rulercraft map
  draws each connected piece of a town as a claim of its own and marks the
  outposts' spawns ("Noswyn outpost Calais", or a number), and
  `src/maps/claims.ts` tells a town's claims apart from that: **the town
  itself** is the claim holding its home block and every claim within
  512 blocks of it, or of another of its claims (islands off its shore);
  an **outpost** is the claim holding an outpost's spawn and what lies
  within reach of it, an outpost in the town itself changing nothing; and
  what reaches neither is **detached**, shown as the map sees it, with no
  guess at why. A site the server runs (a quarry, a wasteland, a treasure
  ship) is no players' town and Towny's rule isn't its: its claims are all
  the site itself, in pieces where the server laid them apart, never
  detached; the piece holding its mark is the one fitted, and another,
  asked about with a right click, is looked at itself. Every part keeps its owner's colour and only its edge says
  which it is: the town's whole and strong, an outpost's striped (its dash
  over a whitewash casing; one striped dark and pale is a town of no nation's), and
  detached claims' thinner and fainter. From the scale of the nation in,
  an outpost is marked at its spawn (a hollow lozenge for Azania's, a
  hollow dot abroad) and named after every town, as its town named it
  ("CALAIS", with "Outpost of Noswyn" beneath from closer in) or by the
  town's name and "outpost"; far out, a nation's claims are one shape,
  outposts and all. The legend shows both, and keeps them apart from the
  server's trading outposts, which are no town's. Every look at a town
  (*Fit to town*, a search, its link preview) frames the town itself; a
  click on an outpost's mark or name, or the town's link from a right
  click on its land or on detached claims, looks at that instead of flying
  to the home block;
  search finds outposts by the names their towns gave them; and only the
  towns themselves count where a nation's name is set, so an outpost
  across the world never stretches it. Azania's own towns keep their
  outposts' spawns in the database (`towns.outposts`), the rest come with
  the world's reading.
- **Getting there.** Players have no `/tp`, so what's offered to copy is
  what they can type: `/t spawn <Town>` for a town, and for anything else
  a town's spawn with the walk from it ("then 40 blocks north-east",
  `src/maps/spawn.ts` → `spawnRoute`). A spot in a town's claims is
  reached from that town's own spawn whenever no other is nearer, public
  or private: its home block in the town itself, and in one of its
  outposts the outpost's spawn (`/t outpost 1`, by Towny's number, for
  its residents alone); claims detached from both have no spawn of their
  own. Anywhere else it is the nearest town's spawn, public ones preferred
  within reason (twice the distance, or 500 blocks more). A spawn that is
  private (Towny's *Public Teleport* off, or an outpost's) wears a lock and
  the word beside its command, the whole of it as the hint — only the
  town's residents can use it. Coordinates stay on the page, as F3
  shows them.
- **Tools.** Search across towns, held sites (by name or by kind: "diamond"
  finds the quarry), places, roads and events, and once the world has
  arrived the other nations and their towns and sites, and the server's
  trading outposts and landmarks ("trading" finds the outposts, and so
  does "spawn"), after Azania's own;
  layer toggles (Azania's own layers, then the world's) and a legend (each
  entry a sample and a label of a few words, in two columns; what a sample
  can't say on its own is its entry's hint); the
  **players online** as a list (the heads button among the controls: everyone
  on the server by nation, the viewer's first, searched by typing, with the total
  in its head; a click flies to the player and opens their card, or in the
  war view hands them to its sidebar, and there every row carries health and
  armour); a **spot asked about** with a right click, or a long press on a
  phone (`layers/SpotMenu.tsx`): a small card there with the block's
  coordinates to copy, the town whose land it is, the nearest town's `/t spawn` and the walk from it,
  in the war view the distance to the banner and the sprint, and a way to
  centre the map there; Azania at a glance (its front, and `/maps/nation/azania`) — its
  photos at the head, then any siege
  Azania is in, first of all; the players' towns, residents and chunks
  with the census's trend; a small ledger of **Holdings**: the sites the
  nation holds, what each pays, and the day's total; Azania's
  **Diplomacy**, friends first; and the rest of the server's sieges.
- **Players (live).** Who is on the server and where, as the Rulercraft
  map's own feed has it, read by the browser itself through the site's
  `/maps/feed` rewrite (`next.config.ts`, `src/maps/feed.ts`,
  `src/maps/players.ts`; no function of the site's runs for it) and kept
  nowhere: the browser asks every four seconds on the beat (two in the war
  view) while the layer is on, in sight or for half an hour out of it
  (less and less often while the map is down). After ten minutes with
  nobody touching the page (`UNTOUCHED_FOR_MS` in `steady.ts`; half an hour
  in the war view, which is made for watching) it rests until the next
  touch, since each ask is one of the month's million CDN requests: a map
  left open would make 900 an hour. The
  positions live in that browser alone — never in the address, never in
  its storage (what the watch keeps of its own readings, for those cleared,
  is under *Azeegle GovSec* below). Each player is a small Minecraft head (`layers/PlayersLayer.tsx`,
  plain Leaflet markers in a pane of their own, moved by one animation
  frame loop, so nothing else on the map is redrawn for a poll) that
  **glides** from one reading to the next rather than jumping: at a
  steady pace over the feed's own beat, so a walk reads as a walk, each
  reading setting off from wherever the head has got to. It glides only
  where a player could have gone: a jump no one runs or flies (a teleport,
  a respawn, `src/maps/motion.ts` → `jumpedBetween`) fades the head out
  where it was and in where it is, a death (a reading at no health) sinks
  it away where they fell until the respawn brings it up again, and a head
  arriving or leaving the feed fades in or out, each a few hundred
  milliseconds. With reduced motion, and while the window is out of sight
  (behind the game, or minimised), where the browser gives no animation
  frames, each head stands at its reading instead, and glides again once
  the page is seen. Azania's residents, matched against the towns'
  resident lists, are ringed in saffron. Two heads that overlap stack by
  where the players stand, the southern one in front, and keep that order
  through a zoom. Every head is the player's
  monogram, an initial in an ink of its own (picked by name, from the
  house's quieter colours: never saffron, coral or the backdrop's night
  sea), with the face laid over it once the face has arrived; so a Bedrock
  player (a name starting with "."), a face still on its way and one that
  won't load all read as a person, never an empty square. A small phone
  follows a Bedrock player's name here and wherever the map shows a name on
  its own (`ui/PlayerName.tsx`, `src/components/site/BedrockMark.tsx`), on
  the sanction lists, under a map in an article, on a town's link preview
  and in the desk's list of users; all of them show the initial for a face,
  and the name keeps its dot, which commands need.
  Names stand
  beside the heads at every zoom, unless the viewer turns that off in the
  layers menu (*Names beside the heads*): a setting of their own, not a
  layer, kept in their browser and never in the address; off, names show
  on hover, on the chosen player, and close in. A click opens a small card beside the
  head: who they are and, if Azanian, of which town; their coordinates to
  copy; and the way there as a player has it, the nearest town's `/t spawn`
  and the walk, since nobody has `/tp`. The heads stand in the echoes of the
  world as the towns do, one for each time the player's spot is drawn,
  gliding and fading together; the echoes' come and go as the map settles,
  so a pan costs no more, and nothing more is asked of the feed. One who
  crosses the world's edge has jumped, and dissolves on the one side as
  they appear on the other. The layer is on by default (it is the point of a
  live map, and costs one shared request every few seconds), switched in the
  layers menu, and remembered in the address's `layers` like the others
  (`players` among them); the players button's list says how many are on.
- **The fighters' records.** What the battle tracker makes of every
  battle (`src/maps/fights.ts`, `src/maps/fighters.ts`; `GET /maps/fighters`,
  counted over the last 60 days and shared at the CDN a quarter of an
  hour; asked for only when something on the page wants it, never on a
  page load and never polled: `components/maps/fighters.ts`), shown
  wherever a player is chosen (`ui/Fighter.tsx`), each line a mark with
  its words after (`ui/Marks.tsx`, the sums in `src/maps/marks.ts`,
  `pnpm test:marks`): the battle sessions they could have fought in and
  did as pips (at any of the session's battles, an ally's included; and
  how many for allies), their tries at the banner as a tally of how each
  ended (held, died, left, cut short), their deaths in the zone as pips
  with those the points confirm filled, minutes at the banner as a meter
  of those in the zone, sessions won and lost as W/L marks, their score
  (the chance they take the banner when they try, times the chance they
  turn up, both smoothed), when they last fought with the side's glyph
  (swords for an attacker, a shield for a defender), and their usual hours
  as a strip of the week with now ringed, in UTC; what the ringed hour
  says ("at this hour on 3 of the last 4 Saturdays") is the strip's words
  and its hint. Counts rather than percentages, since the samples are
  small and the records young: the tracker reads every battle from
  1 November, and until there are any the card says so, as it says "one
  battle: too few to judge". The war view's siege lists **who to expect**
  on each side: how many of that side's residents are on now of all of
  them as a meter, then a row each, those on now first (a dot) and then by
  how likely they are to be fighting at the session's time, each with
  their sessions as pips and their score: the danger on the enemy's side
  and the turnout on one's own; those already at the siege are the
  Fighters roster above, so a group counts them and lists them only when
  opened out, and those with no record yet are one count; and under them
  the residents of each of the side's known allies, each as likely as
  their hours and turnout say, scaled by the share of their fighting
  they've done for allies (an alliance alone brings nobody). Its overview
  ranks the fighters by score, those with two battles or more, each with
  their record as the same marks ("7/9 fought · 6/21 held" and the side's
  glyph), and every roster's row carries the score of anyone who has
  fought, what the score is said once in the roster's head. A player's
  card on the normal map says their record with the same marks.
- **The outlook.** The war view's siege says, under the balance, in one
  headline who has the session (or the siege, in its last) as it stands
  ("Azania takes this session as it stands: hold on.") and, for the side
  behind, what it would take from now (`src/maps/outlook.ts`, pure;
  `panels/Outlook.tsx` draws it): the fewest holders at the banner for the
  rest of the session that would turn it, as head slots set against those
  it has online, allies counted as SiegeWar counts them and drawn dashed
  (an empty slot is a need unmet: "out of reach"), and a padlock, shut or
  open, for whether the leader could leave the banner and still win even
  if every one of the other side online took it (the who and the margin
  in its hint); past the ±7,000 cap, whose points count for nothing. A
  fold beneath (open by itself between sessions) holds the session's
  points as they went and will go (both sides, who held the banner along
  the foot, the projection dashed, and a ring on a side's line where it
  stepped up by kills rather than climbed by the banner, kills close
  together one ring with their number: `src/maps/course.ts`), what each
  side needs for the session and for the siege (the same slots, the
  points and kills small beside them), and the siege's story session by
  session, the **sessions ahead** among its rows (`GET /maps/battles`,
  the tracker's last fortnight: each session's result as a bar with its
  figure at the end and the balance after it, within the cap; the one on
  now as projected; and each to come as forecast, its bar faint and its
  row saying the turnout it rests on, "2.9 v 2.1 likely": how many of
  each side's residents, and of its allies' for the share of their
  fighting done for allies, are likely to fight at its hour, their usual
  hours times their turnout, each fighter more than the other side worth
  about 1,650 to the balance), with the forecast in one line under the
  rows: who is likely to bring more at the sessions left, and the lead
  the side it leaves losing would need going into the other side's
  sessions, when the cap even allows one: the question of which session
  to turn out for. Rough by design, and only as good as the records,
  which a small line says. In the war view the players' list is docked at
  the map's right edge as a folded tab, and fighters beyond the edge of
  the map are marked on its border with their head, a chevron in their
  side's colour and the blocks to them (`layers/EdgeArrows.tsx`), the
  short way on the map, over a seam if that's nearer, the nearest few. A fighter's way back is a track two siege zones long, the
  zone hatched and the banner at its right end, their mark on it and one
  figure after it: the blocks in the zone, or the time back from outside
  (`src/maps/motion.ts`; `components/maps/motion.ts` keeps each player's
  last two minutes of readings beside the live feed while the view is
  on): at the player's own pace when they've been seen moving faster than
  a sprint, the median of their steps with any teleport dropped out, since
  most fly, else at a sprint, the pessimistic figure; both times and the
  pace are the track's words. After a death in the siege zone, a padlock
  and how long the server's lock keeps them from teleporting, the quickest
  the tracker has measured after a death or, until it has, an upper bound.
- **Appearance.** The chrome and the panels are drawn light, dark, or,
  left to the map (*Automatic*, the default), light and dark in the war
  view, as the map always was: the viewer's own setting, at the foot of
  the layers menu, kept in their browser like the names setting and never
  in the address. The components are written in the site's light tokens,
  and the dark appearance is those tokens redefined under the map's root
  (`maps.css`), so every panel, menu, card and sheet follows; the war
  sidebar, written in the dark tokens, is restored there and mirrored in
  the light appearance, its coral and sea the deep ones on sand. The
  map's own ground, the tiles and the globe, stays as it is. An inline
  script in the maps layout reads the setting before the first paint, so
  a viewer who chose dark never sees a flash of sand.
- **Hints.** The panels show the facts and little else; whatever would
  otherwise be a line of small print (how a figure is worked out, what a
  thing is, where the data comes from, what a setting does) is a *hint*
  (`ui/Hint.tsx`): a few words on an ink plate beside the thing, the same
  on the light panels, the dark war sidebar and over the map. It shows
  once the mouse has rested still on the thing for a moment (a pass across
  opens nothing), at once when the thing is focused from the keyboard, and
  on a touch screen after a finger holds on it, or, for the small ⓘ mark
  (`HintMark`) that carries a hint beside a heading, a label or a figure,
  on a tap. It never takes the pointer, closes on Escape (taking it, so
  the popover or the map keeps its own), on a scroll, when the pointer
  leaves or on a tap elsewhere, and stays within the window. Its words are
  in the page for a screen reader whether or not the plate shows
  (`aria-describedby`). The panels' furniture carries one (`PanelHead`,
  `PanelSection`, `Facts`, the front's tiles, a form's `Field`, the survey
  line, the editor's frame), the icon buttons' names are hints rather than
  native titles, and so are the explanations on the map's chips and the
  war sidebar's rosters. What stays on the page: the data, an offline or
  "as last saved" note, an empty state that says why, a warning, a
  control's label.
- **Events.** A pennant on the map where it's held, breathing while the
  event is on (two hours from the start, when no end is given; still for
  readers who ask for less motion), hollow once it's past. A *What's on*
  strip along the foot of the map lists what's coming, soonest first and
  anything happening now ahead of it; past events show only when asked (the
  layers menu). Times are shown in the reader's own time zone; the panel
  says so.
- **When the Rulercraft map is down:** `/maps/status` says so, the page
  notes it is showing the map as last saved, and tiles the cache doesn't have
  leave a plain ground; towns, places and everything else are the site's own
  data, so they never go dark. The world around Azania and the war come from
  the Rulercraft map itself: the last reading stays on the page while it's
  down, and a page abroad says plainly when there's none to show.

**The world around Azania.** The map draws the whole server around the
nation, from two readings of the Rulercraft map's markers that the site
passes on and keeps nowhere: `/maps/world.json`, every Towny town and nation
(`src/lib/world.ts`, types in `src/maps/world.ts`; each claim's corners sent
as steps from one to the next, which halves the download), shared at the CDN for
a quarter of an hour, and `/maps/war`, the sieges and every capital,
shared for three minutes. The browser always asks for the bare path,
which the routes insist on, so every viewer shares one copy.

- **Other nations** (a layer, on by default). The world is asked for once
  the map has settled and the browser is idle, so Azania paints first (at
  once on a page abroad, which needs it), and again every quarter of an
  hour while the tab is in view. `src/maps/abroad.ts` makes it ready:
  Azania's own towns, matched by Towny's id (`MapTown.townyId`), are left
  to the nation's own layers, and every other town gets an address, its
  bounds and its nation. They are drawn quietly under Azania's layers
  (`layers/AbroadLayer.tsx`): a thin edge and a faint fill in the nation's
  Towny colour, tempered so a web red or yellow doesn't shout (the hue is
  kept, the saturation reined in; `nationInk` in `src/maps/palette.ts`),
  and the towns of no nation in an edge by turns dark and pale over a pale
  wash (`FREE_TOWN`), which shows on forest, sand, snow and sea alike and is
  no nation's. Their mark is a disc half pale, half dark; too small to
  outline, one is a pale speck in a dark rim. No nation's name lies across
  them, so the largest are marked and named from far out, the rest where
  every town is (`freeTownFrom` in `src/maps/abroad.ts`). Azania stays the
  one in full colour, and glows saffron among the others: soft discs about
  its towns far out, a casing about its claims nearer. Far out the world
  is nations: their names in spaced capitals across their heartlands (the
  towns about the capital, weighted by the ground they hold; only the great
  ones at the scale of the world), Azania's own underscored in saffron; a
  town too small to draw is a dot, all a nation's claims are one path, and
  a click opens the nation. Coming in, the capitals' names appear, ringed
  dots as an atlas marks them, then every town's, smaller than Azania's and
  placed after them; a click on a dot or a name opens the town, and the land
  is only the ground. A server site another nation
  holds wears the site's mark rimmed in its holder's colour, with what it
  pays, since it changes hands by siege. The pointer over a nation's
  land far out, or over its name or a town's of its nearer in, strengthens
  its claims, in the echoes too, which carry the world like
  everything else.
- **Cultures and religions.** Each town's mayor chooses a culture
  (`/cultures`) and a religion (`/religion`) in game, and the Rulercraft
  map says them in the town's details ("Town Religion - Catholic",
  "Culture - Norse"); the reading keeps both, for Azania's towns
  (Towns → *culture*, *religion*) and for the world's
  (`src/lib/dynmap.ts`). A town that hasn't chosen shows Rulercraft's
  prompt for its religion and a crown for its culture: both are read as
  none chosen. A server site has neither (its culture reads "War", and
  its religion's line carries its terms). A nation's shares, Azania's
  included, are its people's: each players' town's residents count
  towards its choices, and the towns that haven't chosen make a share of
  their own, always last (`beliefsOf` in `src/maps/beliefs.ts`;
  `pnpm test:beliefs`, which also reads a copy of the live map's marker
  file when given one). A nation's panel, and Azania's front, chart them
  under *Culture and religion*: a ring for each beside its key, the
  slices by people and each row saying people, towns and share, the
  towns that haven't chosen hatched and last, a long tail folded into
  "n more", which opens to list them. A name keeps its colour in every
  nation's chart (hashed into `BELIEF_COLOURS` in `src/maps/palette.ts`,
  seven hues checked for colour-blindness against the panels' sand), and
  the pointer or a tap lights a slice and its row together. Where a ring
  would only belabour it, a sentence: "Its one town is Brazilian", "No
  town has chosen a religion yet". A town's panel, Azania's or abroad,
  says its own (`panels/BeliefsChart.tsx`).
- **Trading outposts and landmarks** (with the world). The server's spawn
  town, RulerSpawn in Towny, is no town: it is how the server holds its
  places across the world, its home block a ship far out in the Pacific. The
  world's reading splits it into those places, each a claim of its own named
  by the server's own marker standing in it (`spawnPlaces` in
  `src/lib/world.ts`): nearly sixty **trading outposts**, where players
  trade items with the server at prices the server sets and where new
  players coming through the portals can choose to arrive (the server's
  markers call those at sea "… Trading Ship" and those on land "… Trading
  Outpost"; players call them all trading outposts), and a handful of
  **landmarks** (a temple, a tomb, a party boat). Nobody holds one and no
  siege can take it, so they are `WorldKind`s of their own
  (`src/maps/world.ts`), never `TownKind`s: Azania can't hold one, nor does
  any nation count one among its towns or holdings. Their words and marks
  are in `src/maps/trading.ts`. On the map a trading outpost is a rounded
  square of the lagoon with two arrows passing in whitewash
  (`layers/TradingMark.tsx`), where a town has its dot and a site its disc;
  far out, at the scale of the world, it's a pip, so the reader sees where
  the trade is without a word; its mark comes in with the sites', and its
  name with theirs, in italic, as an atlas sets what isn't a settlement. Its
  claim is edged in lagoon dots over the faintest wash. A landmark is the
  same in a quieter voice: whitewash and grey, with a star, and only from
  closer in. A click opens the place and frames its own claim. Its page says
  what it is, plainly: the trade first, then the portals, then that nobody
  holds it; where it is, and the nearest town's `/t spawn` with the walk,
  since no `/t spawn` leads there; and the three trading outposts nearest
  it. An old link to `/maps/abroad/rulerspawn` lands on the map's front,
  framed on the whole world.
- **Pages abroad.** `/maps/abroad/<slug>` is a light page for a town of
  another nation or of none: its nation, ruler, residents, claims and
  founding, its `/t spawn` when anyone may use it (otherwise, and for a
  site, the nearest spawn anyone may use, anywhere on the server, with the
  walk), a site's pay, Azania's stance with its nation, any siege of it,
  its mayor's description, and the nations that reach it (*Nation reach*
  above). `/maps/nation/<slug>` is a
  nation's: its totals, capital, Azania's stance, its sieges, its reach,
  its holdings and its towns. Both have photos at the head, set there by
  their residents (see *Photos abroad* above), and a town its mayor's
  description; there's no other editing,
  and no census or mayor, abroad. Both are cached like the others; they read the world through
  `src/lib/abroad.ts` (`unstable_cache`, so the read doesn't make them
  dynamic), and tell the map where to open before the world arrives. A
  town that has joined Azania redirects to its own page, and Azania's
  nation to the front. A trading outpost or a landmark has a page of its
  own at the same address (above).
- **The world in numbers.** `/maps/world` is the whole server in figures,
  reached from the front under the nation's own: how many towns, people
  and chunks each continent holds and what share of the world that is, on
  a little map of the world (the land washed darker the more live there,
  every town a dot, Azania's in saffron; a continent picked, there or in
  the key beneath, opens its figures in place and flies the map to its
  towns: its nations with their capitals, its largest, newest and oldest
  towns, how much of its land is claimed, its leading culture and
  religion, the server's places on it, and who's online there while the
  players layer is on); where Azania stands among the nations, one
  headline (its place on its own continent) and, for people, towns and
  chunks, its rank on the one scale of all the nations and its share of
  the world, as marks with the figures beside (`ui/Marks.tsx`); every
  nation ranked, by any of the three, a bar to each row; the towns
  that stand out, largest, widest, newest, oldest and richest; the towns
  standing today by the month they were founded (not a history: the
  fallen aren't in it); and what the world believes. Every figure is
  worked out in the browser from the world the map has already fetched
  (`src/maps/worldStats.ts`; `pnpm test:world-stats`, which also summarises
  a copy of `/maps/world.json`), so the page's server side sends nothing
  but the panel: no world, no marker file, no database. Which continent a
  town is on comes from a quarter-degree grid of the world made from
  Natural Earth's countries, the sea going to the nearest continent
  (`src/maps/continents.ts`, generated by `scripts/make-continents.ts`
  along with the land mask the little map is drawn from), and the grids
  and the figures come as a chunk of their own the first time the view
  opens (`src/components/maps/panels/worldLazy.ts`), never with the map's
  own bundle.
- **Diplomacy** (a layer, off by default; the pennant button beside
  *Layers* switches it, as does its row in the layers menu, a nation's
  panel, and `diplomacy` listed in `&layers=`). Where Azania stands with the other
  nations, set under Settings → Azeegle Maps → Diplomacy or from a nation's
  panel (below), and public on the map, read at a glance as an atlas's
  political page:
  - the map's own picture is veiled in whitewash (`DIPLOMACY_VEIL`), so its
    forests and deserts don't pass for stances;
  - the nations are drawn by stance instead of their own colours, a road
    from green to red through a quiet grey (`STANCE_COLOURS` in
    `src/maps/palette.ts`): allies deep green, enemies red and, at war,
    hatched; the neutral recede to a faint edge, their names dimmed;
  - far out, where claims are specks, a soft glow in the stance's colour
    about every town of a nation Azania holds a stance toward, so its
    towns merge into one patch (`StanceGlow` in `layers/AbroadLayer.tsx`);
    nearer in, a band around their claims;
  - a pennant in the stance's colour before a friend's or foe's name, set
    in bold; on the globe the same names are bold and the neutral dimmed;
  - a siege a friend or foe is in is ringed in the stance's colour
    (Azania's own keep their saffron).

  Its key, at the map's top left (`ui/DiplomacyKey.tsx`), lists the
  nations under each stance, each opening its page and bringing the map
  to it, with the admins' note on hover and the swords beside one in a
  siege; on a phone it folds to the counts. A nation's page says the
  stance in a sentence, with the note, and so does a town abroad of a
  nation that isn't neutral.

  **Setting a stance on the map** (`panels/Stance.tsx`): admins and
  diplomats (Users → Azeegle Maps → Diplomat) get *Set the stance* there: the
  six stances, a note and, if there is one, the **official statement**: an
  article published in the Gazette (`src/maps/statements.ts`), since only
  the Government speaks for Azania, linked wherever the stance is said. One
  taken down, or moved to another paper, stops being linked. All of it is
  saved through `POST /maps/diplomacy` as the signed-in person. The layer, its key and the panels change at once; the
  map holds what was saved ahead of the cached pages until they catch up.
- **Outlaw lists** (`panels/people.tsx`). A town abroad's page lists its
  residents, the ruler first, each with their head, whether they're online
  (while the players layer polls), and `/t outlaw add <name>` to copy with
  a click: Towny takes one name a command, and a player pastes one line at
  a time (said once, in the section's hint, not on every name). A nation's page lists every resident of every town, town by town
  (folded, the capital first), with a search over names and towns. Each
  list, a town's or the whole nation's, copies as names or as commands, a
  line each, for notes or a macro. The names come with the world's reading
  (`people` on each town in `/maps/world.json`); Bedrock players keep the
  dot their server gives them, which is part of the name in game.
- **Sieges**, always, whenever there are any: there's no layer to switch
  off. The war is asked for as the page arrives and every three minutes
  while the tab is in view (`components/maps/war.ts`); offline, the last
  sieges known stay, said to be as of then. A mark stands at each siege
  banner (`layers/SiegesLayer.tsx`): crossed swords on coral, breathing,
  while a battle is fought; a small fire while it's quiet; named "Siege:
  attacker vs defender", and the town besieged edged in coral, with a
  thread from the banner to its home. A click opens a card beside the
  banner with the siege's figures (`src/maps/sieges.ts`, `ui/Siege.tsx`):
  what kind, the battle sessions fought as pips, who's ahead as a tug of
  war against the ±7,000 cap with its figure (the attackers pulling left),
  who holds the banner, this battle's points as a score and its time left,
  the war chest, and SiegeWar's own lines.
  A siege Azania is in — its town besieged, or Azania attacking or
  defending — is unmissable: a larger mark ringed in saffron, the town's
  claims glowing, its name placed before Azania's own towns'; an alert at
  the map's top left ("Cape Agulhas is under siege", with *Show*), the
  same in full at the top of the front, and on a phone the sheet's folded
  line. A besieged town's page and a nation's page show theirs.
- **War view** (`war` in `&layers=`; the swords button beside the
  diplomacy's, or its row in the layers menu). The map for the hour of a
  battle, asked for by the nation's leadership: as little as possible, and
  what matters read in a glance, with the other hand on the keyboard in
  the game. On the map, each siege's **zones** are drawn to scale about
  its banner (`layers/BattleZones.tsx`): the banner control zone, where
  staying five minutes takes the banner, a solid coral ring, within the
  siege zone, where a death costs a side a hundred points and nobody may
  teleport in, a wide dashed one, each named along its top from the zoom
  where it carries a name; every nation's **reach** shows as with the
  diplomacy, Azania's and those of the nation and the two sides the view
  is on named along their rings; the claims, roads and names of every
  town not in a siege fade back, and the places and events step aside. The
  **heads** are fighters: ringed by their side in the siege the view is
  on (attackers coral, defenders sea; worked out from the towns' resident
  lists and the alliances the map knows, `src/maps/alliances.ts`, since
  SiegeWar counts a mutual ally's soldiers for the side: an ally of a
  side's nation wears the side's ring dashed and "ally of American
  Syndicate" on the tag, whose ally and never their own nation, which out
  of context read as that nation being Azania's ally; one the map can't
  place is of neither). The sides are those of the siege the sidebar is
  on; in the overview, which is about every siege, only of a battle on,
  the one the map frames, and the players list says which ("Sides in the
  battle at Hurghada"), or, with none, to choose a siege. The whole head
  unit in the side's colour, a thick ring and the name's plate tinted dark
  coral or dark sea, so one side is told from the other across a crowded
  banner, their names always beside them, and under the name their
  **health and armour as the game's HUD draws them** (and as the
  Rulercraft map shows them): a row of ten hearts, with halves, and a row
  of ten chestplates, the sidebar's own pixel icons, each with the figure
  beside for anyone calling the exact health over voice; low health burns
  and pulses, no armour is flagged in amber, and a reading writes two
  custom properties and two figures, nothing being laid out again; a
  head capturing the banner wears a ring filling in its side's colour over
  the five minutes, and a holder the banner's badge. The players feed goes
  fast while the view is on: every two seconds, only while someone has the
  view open; the rest of the map stays on the four-second beat. The sieges
  come with the players, every 15 seconds as SiegeWar rewrites their
  markers, in every view (`src/lib/livePlayers.ts`; the war store takes
  them up, `components/maps/war.ts`), and the 5 MB marker file is read
  every half minute only when the feed goes quiet in a battle. The war
  store keeps each battle's readings for the session, which is how the
  view knows what the marker doesn't say: the hands the banner changed, the
  pace of the points, and the moment SiegeWar's checks fall.

  The **sidebar** (`panels/WarPanel.tsx`) takes the panel's place, dark
  where the panels are sand; on a phone it is the sheet. The one question
  about every person on it is how much health and armour they have right
  now, so that is the loudest thing wherever a player appears
  (`ui/Vitals.tsx`): ten hearts, with halves, and ten chestplates, as the
  game's own HUD draws them (each row one element masked with the icon ten
  times over and filled to the share), with the figure beside in bold
  tabular type, so nothing jitters at the feed's beat; low health burns and
  pulses, no armour is flagged in amber, and every roster puts the lowest
  health first (a siege's fighters can be ordered by distance instead).
  Everything else, nations' names, counts, labels and notes, is set smaller
  beneath, and nothing in the view is under 13 px. Its overview is the session clock (the hour's
  battle session, or when the next begins: sessions at 13:00, 19:00 and
  01:00 server time) and the sieges, Azania's and battles first, each
  with its score, then the nations in the fight and who of them is online,
  nation by nation (Azania first when it's one of them, and not there at
  all when it isn't; only with no siege anywhere does the view fall back to
  Azania's own). The war view puts the fight it's on first, not home:
  Azania's reach is drawn only when Azania is a side of the siege, or the
  nation chosen, and an Azanian not in that fight wears no saffron. A **siege**, chosen there or by its banner on the map, is the
  battle assessed (`src/maps/battle.ts`, pure and checked by
  `pnpm test:battle` against `docs/war-rules.md`, where the server's rules
  and SiegeWar's scoring are set out): the live score, run on second by
  second between the map's readings at the banner's rate (ten points a
  holder every twenty seconds, times the bonus for taking it back); who
  holds the banner, with how many and at what multiplier, and where that
  was read from (seen in the points, inferred from the hands it changed
  since the session began, or assumed); the time left; the balance now
  and **after this session** if the banner stays as it is, as one bar
  against the ±7,000 cap (`ui/Marks.tsx` → CapBalance: a solid mark where
  it stands, a hollow one where the session would leave it, the figures
  beside it once), with the sessions left, and at the battle's own pace
  of kills when it has one; the verdict (the outlook, below): one
  headline, the holders the side behind needs as slots against those it
  has online, and the padlock for whether the leader can leave the
  banner; under the score, its share split into the banner's points
  (solid) and the kills' (hatched);
  the **captures under way** at the banner, run on the live positions
  the way SiegeWar counts them (`stepCaptures`: a check every 20 seconds
  at the moment the points show, five minutes in the zone, leaving at a
  check cancels), each with a countdown to the check that completes it, a
  bar over the five minutes, and what completing would mean, takes the
  banner, retakes it with the bonus, or joins the holders, "any second"
  once the countdown is out, since the server may need one check more;
  the holders by name when those seen capturing since the view opened are
  as many as the marker counts; each side's count at the banner and in the zone,
  with the allies among them said apart; the **sieges sharing fighters**,
  when another battle is on in which a side's nation or an ally of it
  fights (`sharedSieges`): for each side, that siege, who fights there
  (their own nation, or the ally named), how many of the side's people,
  residents and allies, stand in its zone now, how that battle goes for
  them (ahead, or short of so many holders), and, the line to read, when
  the side could leave the banner here and still win while its people are
  short over there, or the other way about, so a fighter knows which siege
  to be at; each row switches the view to that siege;
  and the fighters within two zones of the banner by side, lowest health
  first, each with their vitals, head and name (an ally with the dashed
  ring and "ally of Syrian Empire"), and where they stand as a track to
  the banner with one figure: "at the banner", the blocks in the zone, or
  for anyone outside the zone the time back, at their own pace or
  sprinting at the game's pace, by their own town's spawn when that is
  nearer (the spawn's warm-up isn't counted). The foot says what is assumed: the two radii are SiegeWar's
  defaults, which the rules don't give (`ASSUMED` in `battle.ts`); the
  ±7,000 balance cap, and no bonus for taking the banner back (SiegeWar's
  default ×3 is off on Rulercraft), were seen in battles (`docs/war-rules.md`).
  The defenders' points, which SiegeWar writes with a minus, are read as
  points earned. A **nation**, chosen there or
  by a click on any of its towns on the map, is who it is, how many
  residents and how many online, its part in a siege (its own, or as an
  ally), its online residents listed with health, armour and their
  distance and time back to the view's banner, and its **allies** as far
  as they're known, each with how: set in Azania's diplomacy, told by the
  diplomats (with their note), or seen fighting together (who, in how many
  battles, and when last); a nation's page abroad has the same list; a **player**, chosen from any roster or by their
  head, is one head watched: the map flies to them and **follows** them,
  reading by reading, until the map is dragged or the following turned
  off, with their vitals as large as the sidebar allows, where they stand
  to the banner, and their coordinates to copy. Escape steps back to the overview; *Leave* puts
  the map back as it was. Nothing of a battle is kept: the figures are
  the map's readings this session, in this browser.

  Without a battle on the server, which is nearly always, the view can
  be built and checked against a made-up one: `MAPS_WAR_DEMO=1` on one's
  own machine (never on Vercel, never in the siege watch;
  `src/lib/warDemo.ts`) answers the war and the players routes with a
  siege of a real nearby town by Azania, real residents of either side
  moving about the banner, and a score, a banner and a clock that run on
  an hourly script; a second siege runs beside it, of the defenders'
  ally's town by a nation the demo's diplomats call Azania's ally, so both
  sides share fighters with it, and the records route serves the two
  alliances. The demo runs on the world as last saved while the Rulercraft
  map can't be read.
- **Nation reach** (shown with the diplomacy layer, and in the war view). A nation may besiege towns only
  within 12,320 blocks of its capital (`CAPITAL_WAR_RADIUS`, about Africa's
  width), and this is that circle (`layers/ReachLayer.tsx`): Azania's about
  its capital, a calm dashed line in the deep sea on a whitewash casing,
  named along its arc; another nation's in its colour while its page is
  open or it's under the pointer. It's sampled finely enough to stay round
  at every zoom, and only the arcs over the page are drawn. It ends where
  the world does — the game's world doesn't wrap, so no capital reaches
  across a seam — so each copy of the world draws its ring cut at its own
  edges: a ring near the east edge stops at the seam, and is seen again
  just west of the west seam, in the echo that is the east edge's
  copy. The pages of towns and nations tell it from where the reader
  stands (`panels/reach.tsx`, the reckoning in `src/maps/reach.ts`,
  `pnpm test:reach`). Any town's or site's page, Azania's among them, draws
  its distance from the capital of the reader's own nation as a bar against
  the reach, the wall where the reach ends (`ReachBar` in `ui/Marks.tsx`),
  unless it's their own nation's; under it, and alone for a visitor or
  someone of no nation, are the nations whose capitals reach it, nearest
  first. A nation's page draws the two capitals' distance the same way, then
  which towns of each lie within the other's reach, as pips with the names;
  for a visitor it says how much of other nations lies within its reach, and
  for its own people whose capitals reach its towns. The pages stay the same
  for everyone: it's worked out in the browser from the world it already
  has. A nation with no capital on the map is said to have none, never
  guessed at.
- **Keeping it quick.** Three hundred-odd towns and some thirty thousand
  claim corners are redrawn each time the map settles, so the drawing is
  lean: the projection is applied as the scale and shift it is rather than
  point by point, a corner within a pixel of the last is dropped, a claim
  off the page or under a pixel is left out, far out a nation's claims are
  one path and a small town a dot, what a click opens is reckoned once, when
  it comes, from where the names and marks were put, one hover handler serves
  every nation, and a hover restyles by a rule of its own, never mid-drag.

**The world as a globe.** The Rulercraft world is a map of the Earth, two
blocks wide for every one tall, so it wraps round a ball as the Earth's own
maps do: zoom out past the whole world, or press the globe button under the
zoom, and the world is a globe, the flat map's own picture of it on a
sphere, every nation edged and washed in its colour as the flat map draws
it, Azania in saffron and glowing, the great nations named, the server's
trading outposts, the sieges and the players online as dots, a faint
graticule every 30° and a soft light on it so it reads as round, and a
lagoon light about its limb. Where two names would meet, the greater keeps
its place (Azania's first, then the open nation's, then by the ground each
holds) and the lesser fades out, with a clear gap kept between any two; a
name keeps off the outposts and Azania's towns where it can (where it
can't, it takes the place covering the fewest, and a lesser name gives way
rather than sit over more than one), lies whole on the page and never
under the map's controls or notes, even ones that come while the globe is
still; and while the globe turns, the names already shown keep their
places, so none flickers as they pass one another, and one made to move
glides only where its way is clear and there's room to spare, so none
passes over another and none is sent on again at once, rank having its way
again once it rests (`src/components/maps/globe/labels.ts`). The Arctic,
sea and patchy ice that would otherwise pinch into a starburst about the
pole, is read along its circles of latitude and, over its last few degrees,
across ever more of them, fading into each circle's own colour, so the sea
and the ice gather into a soft haze with no point where everything meets,
as the pole closes and never on the flat map (`POLE` in
`src/maps/globe.ts`). Drag it to turn it, north always up and tipped
no further than 75° towards a pole, a spot on the ice faced from there (let
go while moving and it spins on); the wheel, a trackpad or two fingers zoom
it about where they point. The pointer over a dot is told what it is
("Trading outpost · a ship at sea", as the search says it, "Siege · a battle
on", a player "Online now"), over a nation its name, and once the hand lets
go and the globe is still, what is under it then; a siege with a battle on sends out a coral ring, again and
again, while it faces the reader; with diplomacy on, Azania's reach lies
on the ball as the flat map draws it; and when Azania is round the back, a
small saffron arrow and *Azania* wait on the limb, the short way round (slid
round the limb to where there's room beside the globe, on a phone's narrow
sides), and turn the globe back to it; they wait there too, the arrow
pointing back in, while Azania is in sight but its name has no room, so
Azania is always named or pointed to. A click lands on the flat map there and opens what was
clicked: a nation, a trading outpost, a siege's card, Azania's front, or
open ground, close in, a town of no nation's land among it (a dot has the
room it has on the flat map over the sea and open ground, but over a nation
must be come nearer to, so a tap on a nation beside a dot opens the
nation). The search stays on the globe: what it finds, the
globe turns to, its panel opens beside it and its nation is lifted. With the
globe focused, the arrows turn it (Shift for further), plus and minus zoom,
Enter opens the flat map at the middle, Home turns to Azania and Escape goes
back; at the keyboard, a small saffron ring marks the middle and a chip
beside it names what Enter would open there, and a screen reader is told
what faces it. `&globe=1` in the address opens
the globe, facing `at`'s spot at its zoom (−8 to −5; within a quarter of its
resting zoom, which the address can only come near, at that); back and
forward never open or close it, and a page opened from it carries none.

- **Curling up, and back.** The globe is the flat map, curled. Pulled out
  past its farthest zoom (the wheel or a trackpad held on, two fingers
  pinching on, or a fresh press of the minus key), the flat map is drawn
  over itself as its own twin, the same to the pixel, echoes, seams and
  all, and the original veiled beneath; the twin then rolls round a ball
  that tightens as the pull goes on, its edges rolling back first and its
  poles gathering, and let go far enough it closes into the globe, which
  eases to the middle of the page as the deep comes up behind it. The ball
  rolls up upright and tips to the reader's latitude only as it closes, so
  its open poles and the gap still open at its back never show. Let go
  short of it and the map springs back flat and says to keep zooming out:
  a mouse's wheel needs two notches, one springing back however far the
  mouse says it turned. A pull counts only from a moment's stillness at the
  farthest zoom, so a fling that merely reaches it never curls (`PULL` in
  `src/maps/view.ts`). The button curls the map up too, from far
  enough out; from closer in, where the curl would start from a sliver of
  the world, the globe fades in. Every way back (Escape, the button, a
  click, Enter, zooming in close) unrolls the globe into the flat map where
  the reader was looking: the flat map is stood beneath it first, the same
  spot under the same pixels at the same scale (zoomed in close, the spot
  under the pointer, which the ball turns to face as it unrolls), and
  whatever the flat map then flies to (a nation's framing, a spot at sea
  close in) it flies to from there, landing in the same room the globe
  rested in: on a phone, between the search and the sheet. Escape, the
  button or the zoom in pressed while the globe is still on its way up
  turns it back the way it came. The globe
  rests a little above the middle of a wide map, clear of its foot, and
  curls up about that point, so the spot there is the one it faces and the
  one it hands back; and a globe looked at and left without being turned or
  zoomed goes back to the flat map's own zoom, or as near it as the globe
  comes (−5 at the closest), so a look at the globe and back from far out
  leaves the flat map as it was. The zoom buttons pressed as it hands
  back are the flat map's, once the globe has gone. Each
  frame of the unrolling meets the flat map as it then stands, so a zoom
  carried on past the hand-back carries on zooming the flat map about the
  same spot. However the globe came, the flat map stays veiled beneath it
  until the ball lies flat, so the reader never sees two maps. The sheet is rolled round a
  sphere of radius R/t, one formula for the flat map at t = 0 and the globe
  at t = 1 (`curlSpot` in `src/maps/globe.ts`, and its twin in the shader).
  For a reader who asks for less motion, the globe fades in and out instead,
  and nothing spins on.
- **Light to carry.** It is drawn with plain three.js by shaders of the
  map's own (`src/components/maps/globe`, the arithmetic in
  `src/maps/globe.ts`), and fetched only when someone means to open it (the
  pointer coming to its button, its focus, or the first pull past the
  farthest zoom), so the map's first load carries none of it; asked for
  while its code is still on its way, its button wears a turning saffron
  ring. The world's picture comes with the code, from the browser's cache,
  decoded off the main thread (`src/components/maps/globe/sheet.ts`), where
  taking up the flat map's own would decode it all again on it as the first
  frame is drawn. It draws a frame only when something has changed, nothing at all
  while closed, out of sight or under a phone's sheet, and a minute after
  closing it gives its memory back. The borders are read from a picture of
  numbers, one per nation, painted from the claims in the browser's idle
  moments (`src/maps/raster.ts`), which also says what was clicked, so what
  is drawn and what is picked never disagree. Where the browser can't draw
  it at all (no WebGL 2, or a shader refused) the button goes for the
  session, a note under the controls says why, and the flat map, which
  stays underneath all along, carries on. A context lost and not given back
  in a moment, or lost twice in a minute while the page is in sight, hands
  back to the flat map with a note, the button staying for another try; a
  tab put away, which may lose its context as a matter of course, is waited
  for until the reader is back. A context lost in sight while the map curls
  up or unrolls isn't waited for, and the flat map is unveiled at once,
  while one lost as the globe lingers closed is let go of quietly, to be
  made afresh when it's next wanted. Should the globe's code not come (the
  connection dropped, a deploy replaced it), a note says so to the reader
  who asked, the button stays, and a reload brings it.

**Drawing on the map.** Sign in (*Sign in* at the map's top right comes back to the map)
and, with rights, the pencil in the map's corner offers what you may do;
everyone else only looks. Your name, at the map's top right, says on hover what you may do
("draws anywhere", "Mayor of GirlieTown", "map views only"), so
nobody has to guess. Who you are is asked of the Registry once the page
is in the browser (`/api/users/me`), and asked again, with a pause between
tries, when the connection drops: only the Registry's own word makes a
visitor of you. When it can't be reached at all, the map's top right says so,
with *Retry*, rather than showing *Sign in* to someone who is signed in;
it asks again of its own accord when the browser comes back online.

- **Places:** drop the pin, trace a building's outline if there is one (click
  around it; the first point or *Enter* closes it), then name it, pick its
  category from the icons, add a line or two and, for somewhere underground
  or in the sky, a height. A traced outline is edited point by point like a
  road (below).
- **Roads:** click along the course point by point (*Enter* or a double-click
  finishes, *Backspace* takes a point back), give it a name and a class. The
  length is shown as you draw. A road is **straight** from point to point
  unless you choose **curved**, when it bends smoothly through them, one
  bend flowing into the next (a centripetal Catmull–Rom curve, `roadCourse`
  in `src/maps/geo.ts`, which never loops or overshoots). The curve is what
  the map draws, what the length measures, and what the server checks a
  mayor's road against, so a bend can't swing outside the claims.
- **Editing a line**, whether a road, an outline or a map view's line or
  area, is one grammar on the map (`src/components/maps/editor/Tools.tsx`),
  and the panel shows it with the handles as they're drawn:
  - **drag** a point to move it;
  - **press the line itself** — on the bend, for a curved road — or the
    small **+** halfway between two points, to add a point right there,
    picked, and drag it into place (with a mouse, a ghost **+** rides along
    the line under the pointer first);
  - **click** a point to pick it, and a chip beside it offers *Remove*,
    *Sharp corner* (a curved road's inner point: a sharp turn, as at a
    junction, drawn square; alt-click does the same) and *Continue from
    here* (an end: drawing carries on from it, the road run the other way
    first if it was the start). Clicking a point twice, right-clicking it,
    or *Delete* removes it; a line keeps at least two points, an outline or
    an area three;
  - **a line of many points** (over 40: a river, a freehand stroke) shows as
    many handles as there's room for on the page and a dot for each of the
    others (`editor/points.ts` → `roomFor`), so closer in every one of them
    can be dragged;
  - **at the world's edge** (`editor/edge.ts`) a pin, or a line's first
    point, goes down on either side of the seam, at the real spot, and
    what's drawn stays on the side it was drawn as the map moves. A pin
    alone can be dragged over; one road, outline or highlight can't lie on
    both sides, since the game's world ends there and its points would be
    joined right across the map: a click over the seam adds nothing, a
    drag stops at it, and a small note beside the spot says so
    (`editor/EdgeNote.tsx`) while the line stays in hand;
  - **undo and redo** step through the session's drawing (⌘Z/Ctrl+Z,
    ⇧⌘Z/Ctrl+Y, or the two buttons in the editor's head), one step per drag;
    the words typed in the fields are the fields' own to undo.
- **Events:** at one of your town's places or at a point you pick on the map,
  with a start, an optional end, a host and, optionally, the article
  announcing it.
- **Edit, move and delete** anything from its panel: *Edit the course*, *Edit
  or move*, stand right under its name for those who may. Mayors see their
  own towns' claims in gold while drawing and are told before saving when
  something reaches outside them; the server checks again and its refusal
  is shown as it comes. A save that never reached the Registry says so and
  keeps the draft where it is, with *Try again*. Mayors also write their
  town's description from the town's panel, in any nation, and whoever may draw in a town
  sets its photos there (*Edit photos* on the lead, *Add photos* while it
  has none); the nation rank sets the nation's on the map's front; and the
  residents of a town abroad set its photos and its nation's on their pages.
- **Map views** (for anyone who writes articles): choose *New map view* and
  a frame appears on the map in the aspect you pick (wide, square, banner);
  move and zoom the map to set what it shows, choose the layers in the
  picture, then mark it up with the **highlighter**: a pen for
  freehand strokes, lines point by point, shaded areas, pins and short
  notes, in the fixed inks (red, gold, sea, green, rose, ink, white), with
  three weights, an optional arrowhead, and **Curve**, which draws a line
  as one smooth curve through its points (a start, a bend and an end make
  an arc; `src/maps/curves.ts`, `pnpm test:curves`), its arrowhead following
  the curve. Pick a highlight to change its
  ink or label, edit its points as a road's, or remove it. Save, and the
  panel says how to use it: in the Registry, add a Map block to an article
  and choose the view by its title. A view is a framed piece of the map for
  that block: readers see it in the article, or through its link
  (`/maps?view=<id>`), never on the public map. **Your map views** has a
  home on the map's own front for anyone who may draw them (everyone's, for
  staff), and under the pencil: each to *Show* on the map, *Edit*, or
  *Copy link*.

Writes go through Payload's REST API as the signed-in person
(`src/components/maps/api.ts`), so every rule in the collections applies
however the request arrives. A request that never gets through — the
browser's "Failed to fetch" — is said in one plain line ("Couldn't reach
the Registry; your connection may have dropped"), with *Retry* wherever
something was being fetched.

- **Which towns are Azanian:** set under Settings → Azeegle Maps. Every town of the named Towny nations counts, plus any town listed by name, such as towns that haven't joined yet.
  - The Towny nation is "Azania" (it was "Canada" until October 2026). When Towny renames it, the next reading follows by itself: if a named nation is gone from the map and most of the towns that counted under it now share one other nation, the settings take that name, and the reading's note says so. A nation that falls apart is no rename; its towns stop counting until an admin names where they went.
  - `src/lib/towns.ts` reads the map's marker file into the **Towns** collection.
  - If the map **loses its markers** (for a day or two around 29 December 2026 its Dynmap gave the towns' claims but not their homes, capitals, outposts or the trading posts), they're taken as last known from `src/lib/known-markers.json` (`src/lib/knownMarkers.ts`), as long as they still lie on the town's land, and the sync never writes nothing over a home it has. Towns founded since have none until the markers are back. Renew the file now and then with `pnpm keep:markers`, which refuses a map that has lost them; `pnpm test:markers` checks it.
  - Towns are keyed on Towny's own town id, so a renamed town keeps its places, mayors, description and photos. A town that leaves or falls is kept, marked. The sync writes only what Towny says, so the description and photos, written on the map, are never touched by it.
- **Diplomacy:** also under Settings → Azeegle Maps, a nation, a stance (allied, friendly, tense, hostile, at war), a line for readers and an official statement to link. Every nation not named is neutral. It is public: the map's diplomacy layer, the front and the nations' pages show it to anyone, and the siege alerts tell the sieges Azania's allies are in (see *Discord announcements*).
  - Nations and towns in these settings are **picked from the Rulercraft map** rather than typed (`src/components/admin/WorldNameField.tsx`, reading `/maps/world.json`), so they're spelt as the map has them. A name saved before and gone from the map since stays, marked "not on the map now".
  - **Admins and diplomats** can also set a stance from a nation's panel on Azeegle Maps: an admin makes a member a **diplomat** under Users → Azeegle Maps (editors too). `POST /maps/diplomacy` (`src/app/(frontend)/maps/diplomacy/route.ts`) sets one nation's stance, note and statement, or takes it off the list with `neutral`, leaving the rest as it is; it takes only a nation on the map now, or one already listed, and never Azania.
- **When the map is read:**
  - every five minutes in the battle sessions' hours and every quarter of an hour otherwise, by the **watch** (`/maps/watch`, `src/lib/watch.ts`): two jobs at cron-job.org ask for it (set up in an admin's account there; they need no password; see **The watch's schedule** below), and it reads the marker file once, brings the towns up to date when the last reading is ten minutes old, and tells the **siege alerts** (see *Discord announcements* below). So Azania's towns are some ten to fifteen minutes behind Towny's own markers, visitors or none;
  - after a page of Azeegle Maps finds the last reading a quarter of an hour old, should the schedule stall;
  - once a day by Vercel's scheduler (`vercel.json` → `/maps/sync`; the free plan allows no more), which also writes the day's **census** (residents and claimed chunks per town) for growth charts.

  A reading that changed anything a page shows refreshes Azeegle Maps' cached pages, so the next visit has it (`refreshMaps` in `src/lib/towns.ts`). `/maps/sync` reads at most every ten minutes and `/maps/watch` runs at most every four, whoever calls them; with `CRON_SECRET` set, a call bearing it as `Authorization: Bearer …` always runs. A GitHub schedule (`.github/workflows/watch.yml`) asks too, as a fallback should the cron job stop: GitHub runs a five-minute schedule only every few hours in practice (three runs in its first fifteen hours), so it can't be the watch's clock, but it costs nothing on a public repository and pauses after 60 days without a commit; *Actions → Watch the Rulercraft map → Run workflow* runs it at once, and re-enables it. Two callers are harmless: the watch runs at most every four minutes, and tells each thing once.

  **The watch's schedule.** Vercel's free plan meters the functions' CPU (4 hours a month of Fluid Active CPU; on 1 November 2026 the account went over it and Vercel paused every deployment until 1 December), and the watch is the one thing that runs whether anyone looks or not. Its clock is two jobs at cron-job.org, in the **Europe/Berlin** timezone so the sessions' hours follow summer time: `*/5 1,13,19 * * *` (every five minutes in the battle sessions' hours, 01:00, 13:00 and 19:00, when the battle tracker needs a run every five minutes to read a battle end to end) and `*/15 0,2-12,14-18,20-23 * * *` (every quarter of an hour the rest of the day: a siege laid or a town changed is told within fifteen minutes). That's 120 runs a day rather than 288. The watch itself runs at most every four minutes in a session's hour and every twelve otherwise, however often it's asked (GitHub's fallback schedule, `.github/workflows/watch.yml`, knocks every half hour). The map in the browser costs no CPU at all: it reads the Rulercraft map's live feed itself, through a rewrite (`/maps/feed/<since>`, `next.config.ts`; Rulercraft's map sends no CORS header, so a page can't read it from another site, but a rewrite is the same site to the browser and Vercel's network forwards it without a function), every four seconds, or two in the war view, and makes sense of it in the browser (`src/maps/feed.ts`); each ask is one of the CDN's requests (a million a month on the free plan). The battle tracker reads the feed on the server every five seconds while a fight or a try at a banner may be on and every fifteen otherwise, over one kept connection, the war view's check on the 5 MB marker file every two minutes, and the map's pages are regenerated at most every quarter of an hour (and at once when the watch sees Azania's towns change).

  **Most runs leave the database asleep.** Neon's free plan stops its compute after five minutes without a query and counts every minute it's awake (about 100 compute-hours a month); a watch that asked the database something every five minutes kept it awake around the clock, some 180 hours a month at its smallest size. So each run that goes to the database leaves a note in Vercel's runtime cache (`src/lib/quietWatch.ts`): fingerprints of everything a run would write or tell (Azania's towns as the Towns collection and the census hold them, who lives in the towns and nations a list names, the sieges as the alerts see them: which, who besieges, a battle on, sessions fought), what the database said to read the map by, and whether anything is pending (a siege gone from the map, whose end is told minutes later; an alert Discord didn't take). The next run reads the map, takes the same fingerprints, and when they match and nothing is pending, it writes the note and stops: no query at all, and a page of Azeegle Maps takes the towns as fresh too (`syncIfStale`). Anything different, anything pending, a new day (the census is daily), six hours since the last full run (the outage copy is saved on full runs, so it's at worst that old), or no note (the cache is regional and now and then lost), and the run is full, as before. The score, the banner, the clock, and the towns' banks change no fingerprint, since nothing the watch keeps or tells says them. The watch's answer says which it was and why (`database`). Payload itself is started only when a run needs the database (`/maps/watch` hands the watch a getter): its database adapter connects as it starts, and a connection alone would wake the database on every cold start of the function. `pnpm test:quiet-watch` checks what wakes the database and what doesn't.

  **The battle tracker and who's online.** Each run also notes who is online (one small read of the map's live feed), a bit per player per five-minute slot of the day, gathered in the runtime cache and added to the database's **Presence** (`presence-days`) on a full run (`src/lib/presence.ts`): the fighters' usual hours. And when the map shows a battle (or, during a session's hours, any siege at all: the marker file can be a minute behind a battle's start, and the live feed's own marker updates say it within seconds), the watch answers and then keeps reading the live feed for most of the five minutes to the next ask (`after()`, `maxDuration` 300), so a battle session is read end to end with gaps of seconds (`src/lib/battleTracker.ts`): every five seconds while a fight or a try at a banner may be on (within 250 blocks of a banner, players of both sides, or one of neither side with anyone; by the banner, anyone but the side holding it; or a fallen fighter followed to their first teleport: `watchClosely` in `src/maps/fights.ts`), and every fifteen while nobody's there or one side alone holds its banner, well inside the 30 seconds that make a gap, so the hour is still covered. On the three battles logged from the map that's 23–57% fewer readings with every fighter's side, tries held, deaths and minutes in the zones the same (`pnpm test:fights`). The readings go over one connection kept open (`src/lib/livePlayers.ts`): a new one for each, as fetch would open at this pace, cost three times the CPU in its TLS handshake. For each siege with a battle on, every player within 250 blocks of its banner is kept reading by reading (distance to the banner, health, armour), with the marker's banner and points; at the end of each stint it's added to the battle's row in **Battles** (`battles`, one per siege per session), and the battle is worked out again from all of it (`src/maps/fights.ts`): for each player, their side by where they live, minutes in the siege zone and at the banner, every stay in the banner zone and how it ended (**held**: five minutes, or the banner turned their side's; **died**; **left** alive; **cut** by the session's end or a gap in the readings), whether their side held the banner when they stepped in (then they were becoming one more holder) or they were a holder already (then it's no try, and their record leaves it out), and their deaths (a reading at no health, or a jump no one runs that lands them at full health from less), each confirmed when the other side's points rose by a kill's worth soon after, beyond what its holders earned at the checks in between (`killsBetween`, so a side holding the banner with many doesn't seem to kill at every check). One who lives with neither side (an ally) is told by their play: a stay that turned the banner or joined its holders, or a death the other side scored (`ally`, `by: 'banner' | 'kill'`); when their play shows nothing, by a known alliance (`by: 'alliance'`). Each fighter's nation is kept with the battle. Plus who could have fought: the two sides' residents online during it. The banner zone is 18 blocks around the banner, off any town's claims, as the server says in game when a capture starts ("Remain within 18 blocks of the banner, but staying out of the town, for 5 minutes"); a reading on a town's claims within it is kept as just outside it (`inBannerZone`, `claimsNear`, and the same in the war view's capture count). A step out of the banner zone shorter than one of SiegeWar's 20-second checks doesn't end a stay. A stay is **held** when the marks show the capture completing as theirs would, the banner turning their side's or its holders growing five minutes after they stepped in (`captureCompleted`), not merely for the time spent there; an ally's side is told the same way. A death from full health between two readings is told by a jump away from the banner and the other side's hundred together. The analysis has a version (`ANALYSIS` in `src/lib/battleTracker.ts`, kept on each battle as `analysis`): when it changes, the watch's full runs work out again, a few at a time, the battles an older one worked out, from their readings while those are kept (`reworkBattles`). The readings themselves are kept 60 days (for working a battle out again should the siege zone's size turn out otherwise than assumed), what was made of them for good. Reading is held to 60 hours a month (`MONTHLY_HOURS`), about a third of the free plan's memory-time, so it can't crowd out the rest of the site; the logs say each stint (`[battles] …`: its readings, how many at the quiet pace, and its CPU, the reading's and the saving's apart). `pnpm test:fights` checks the reading of a battle, on made-up stays and on two real ones logged from the map (`scripts/fixtures/`): Cyprus's second session, and South_America_Quarry's first, with a reversal, allies and four confirmed deaths. **`/maps/fighters`** counts each player's record from the last 60 days of battles (`src/maps/fighters.ts`): battle sessions they could have fought in and fought in (by the session, not the battle: one at an ally's siege, or at one of their nation's two sieges at once, isn't counted absent from the other), battles fought, sessions fought for an ally, minutes in the zone and at the banner, stays held, died, left, cut, deaths and how many the points confirm, sessions their side won and lost, the side they last fought on; and their usual hours from the last 28 days of presence, 168 shares, one per hour of the week (UTC, Monday first). The CDN shares it for a quarter of an hour, so the database is asked at most that often, and only while someone's looking. `fighterScore` (0–100) ranks fighters: the chance they take the banner when they try times the chance they fight in a session they could, each smoothed toward an even chance so one lucky try doesn't top the list; `expectedAt` says how likely they are to be fighting at a given time, from their usual hours and their turnout. **The outlook** (`src/maps/outlook.ts`, `pnpm test:outlook`): for a battle at a moment, `outlookOf` says what each side needs from now, to finish the session ahead and to have the siege balance on its side after it (to win the siege, in its last session): points and kills short, and the least holders at the banner for the rest of the session that would do it (taking it first when they don't hold it, five minutes, the enemy's holders earning meanwhile; or joining their holders, five minutes each), and whether they have that many online; whether the side ahead could leave the banner and still win, even if every one of the other side online took it (`safeToLeave`); and the points the ±7,000 cap makes count for nothing (`overCap`). `forecastSiege` takes the siege's sessions still to come (`sessionsAfter`) and, from who usually turns up at their hours, says how many of each side are likely to fight (allies counted for the share of their fighting they've done for allies, `allyShare`), the side likely to bring more, a rough swing (each fighter more ≈ 1,650 points, a holder for the hour less the capture), the balance after each within the cap, and, for the side it leaves losing, the lead it would need going into the other side's sessions and whether the cap even allows it. **Getting back** (`src/maps/motion.ts`, `pnpm test:motion`): a sprint (5.6 blocks a second) is the pessimistic figure, since most fly: a fighter on an elytra was seen covering 22–33 blocks a second. A player's own pace is read from their recent readings: the speed between each two, each taken as the median of it and its neighbours (so a teleport, one huge step, drops out), and the middle of the moving ones (`paceOf`). A death in a battle keeps a player from teleporting for a while; seen: 258 and 212 seconds after two deaths, so at most about three and a half minutes (`TELEPORT_LOCK_SECONDS`). `returnOf` gives the time back to a banner pessimistic and at their own pace, straight there or by their town's spawn once the lock lets them. The battle tracker follows every fighter who dies in a siege zone until their first teleport (`respawns` on the battle's row), and `/maps/fighters` gives the quickest seen (`lock`), which is the lock's measure once there is one. **Alliances** (`src/maps/alliances.ts`, `pnpm test:alliances`): the Rulercraft map shows none, yet SiegeWar counts a mutual ally's soldiers for either side of a siege, the defenders first (the besieged town's residents, then its nation's soldiers or their allies'; a town of no nation has no allies), then the attackers (docs/war-rules.md → Who fights for whom). So alliances are known three ways: Azania's own by its diplomacy; others' as the admins list them (**Settings → Azeegle Maps → Alliances**); and as the battles show them, a player of one nation having taken the banner for another's side (once it has, deaths only the other side scored count towards it too, leaving out those with one of that side's own soldiers falling within 45 seconds, whose points they may have been: `sideGuessed`; deaths alone never do, however many, since rivals who meet in enough battles would come to look like allies), within 21 days of the last time and not since the two fought each other (`alliancesSeen`). `/maps/fighters` serves them all (`alliances`) for the war view, **`/maps/alliances`** serves them alone for a nation's panel (kept six hours at the CDN and served a day stale while it asks again, so looking at nations in peacetime doesn't wake the database), and the battle tracker loads them for each save (`src/lib/alliances.ts`). `allegianceOf` puts a player on their side SiegeWar's way, as an ally when it's by an alliance; `sharedSieges` names the other battles on at once in which a side's nation or its allies fight, where its fighters may be needed or have gone. **`/maps/battles`** serves the last fortnight's battles, each session's result and its points a minute, for the story of a siege (CDN five minutes).
- **While the Rulercraft map is down:** Azeegle Maps carries on with what it last read. Azania's own towns are in the database anyway, and the CDN keeps the map's pictures (tiles and the whole-world sheet) for a month after the map last answered. The rest of the world and the war were kept only in a server's memory, which a fresh server lacks, so the watch also saves them, every quarter of an hour, to the database (*Map snapshot*, a hidden global; `src/lib/snapshot.ts`). When the map doesn't answer, `/maps/world.json`, `/maps/war` and the pages abroad fall back to that copy, marked `offline` with when the map wrote it: other nations, their panels and charts, the towns abroad, the search and the last known sieges all stay, under the banner that says the map is as last saved. A server that finds the map down doesn't ask again for a minute, so pages don't each wait out its timeout; with no copy saved either, the routes answer 503, so the CDN keeps the copy it has rather than taking an empty world in its place. The players online are live only, and show none.
- **Server sites:** some Towny towns are run by the server itself, and their rulers are bots (`Ruler1`, `Ruler2`, …). Quarries, wastelands and treasure ships pay whichever nation holds them and change hands by siege; there are a few others. The server's spawn town is a bot's too, but it is no site: it holds the server's trading outposts and landmarks, which nobody holds and no siege takes, and the map shows each on its own (see *Trading outposts and landmarks* above).
  - The reading tells them apart by the ruler, and keeps each one's kind, what it pays a day, what a quarry produces, and its terms as the map gives them (Towns → *kind*, *income*, *resource*, *site's terms*).
  - A held site is part of Azania on the map, but it isn't a town: it has no census, isn't counted in the nation's growth, and is nobody's `/t spawn`. The front's figures count players' towns alone.
  - On the map a site reads as ground the nation holds rather than a town it built: its claims are hatched in the treasury's gold with a dashed edge, and at its home block, where a town has its lozenge, it wears a mark — a whitewash disc rimmed in gold with the kind's glyph inside: a gem tinted by what the quarry produces (diamond, emerald, iron, gold, coal), a ship, a bare tree for a wasteland, a banner for any other site. Its name is set in gold ink with a line beneath saying what it gives and pays ("diamonds · $333 a day"), placed by the label plan after the towns' names. The words, tints, glyphs and the terms said kindly are in `src/maps/sites.ts`; the mark in `src/components/maps/layers/SiteMark.tsx`.
  - Nobody is mayor of a site. Someone given one to draw in is said to "draw at" it beside their name, and a place there names the site, not a mayor.
- **Who draws:** places, roads and events, in any town of any nation, by where a player lives, and more widely by rank.
  - **Residents.** Anyone signed in whose account has a Minecraft name the Rulercraft map lists among a town's residents adds places, roads and events inside that town's claims, up to thirty a day, and changes or removes what they added while they live there. The town's **mayor**, as the game says, also writes the town's description, changes what was added under them and may take anything in the town off the map. The rules are in `src/maps/standing.ts` (`pnpm test:standing`) and the server holds to them on every save. The browser works out the same from the world it has already loaded (`src/maps/homes.ts`, `pnpm test:homes`; `rightsOver` in `src/maps/data.ts`), so the buttons show only where they'd work and the pages stay cached and the same for everyone. The map says so on its front (*You live in …*), on the town's page (*Places here*, on a town abroad's too) and under the pencil; while something is drawn, the town's claims are gold and nothing is saved outside them. An account with no player's name is pointed to `/account`.
  - **Owners.** A resident says a place is theirs (*This is mine*); the mayor finds it waiting on their town's page and on the map's front, and answers, or names someone themselves, who may live anywhere: an embassy is its ambassador's. The picker offers the residents, then finds players by their name, town or nation in the world the browser already has (`src/maps/owners.ts`); a name the map doesn't know can be used too. The owner writes the place's name, description and hours, in a small form, and nothing else. A resident who has left the town is shown as its former owner; one named from outside stays its owner wherever they live, while the town stands. The owner may be a **company** of Azeegle Business instead of a player: a resident asks for one they keep, or the mayor names any in the register (Azeegle's own only by an admin). It's the company the place belongs to (`company`) with the town's word that it owns it (`companyOwns`), so an edit of the place can't change it; whoever keeps the company writes the same as any owner, wherever they live, and a company handed on takes its places along. Its keeper gives a place up on its page, on `/account` or at `/business/desk`. A company that's closed or struck has no say and isn't named until it's back. It's a note on the map alone and says nothing about the plot in the game (`src/lib/ownership.ts`, `/maps/ownership`).
  - **Removing** takes something off the map and keeps it for thirty days in the trash (for good, if a mayor hid someone else's); *Undo* is offered at once, and staff bring back anything later from the admin panel.
  - Who added a place, a road, an event or a photo is told quietly at the foot of its page, by their name in the game.
  - A **photo** on a place needs an admin's word for those who signed themselves up (Users → Azeegle Maps); everybody else may add them where they draw.
  - What someone saves, changes or removes shows in their own browser at once (`src/components/maps/changes.ts`, laid over the cached page until it catches up). Without a rank, a save refreshes the pages that show it (its own, its town's, its nation's and the front) and the rest of the map follows within its quarter of an hour; with one, the whole map is made again as before (`/maps/revalidate`).
  - Beyond their own town, admins make a member **mayor** of towns (Users → Azeegle Maps). A mayor draws and edits places, roads and events inside those towns' claims, and writes the town's description. The claims are checked on every save.
  - A town's **photos** are for whoever may draw in it (below: its mayors, its residents of the town rank, the nation rank and up, staff); its **description** for its mayor, as the Rulercraft map names them, the mayors an admin appointed, and staff. The Towns collection lets anyone who may draw in a town update it, and says field by field what each may change: the photos (`photographTown`), the description (`describeTown`), and nothing Towny says (`src/access/maps.ts`). The **nation's photos**, on the map's front, are for staff and the nation rank and up: they may update Settings → Azeegle Maps through the API, which refuses them anything but the photos (`src/globals/AzaniaMaps.ts` → `onlyAdminsSetMore`); reading the settings, and the rest of them, stay the admins'.
  - A town's **description**, up to 600 characters, is saved through `/maps/about` (`src/lib/describe.ts`), by one rule for every nation (`mayWriteAbout` in `src/maps/standing.ts`): the mayor the Rulercraft map names, and staff; in Azania's towns also the mayors an admin appointed, and abroad the world rank. One of Azania's towns keeps it on itself, a town abroad beside its photos. It stays when the town gets a new mayor, who may change it, and saving it has that town's page alone made again.
  - The **photos of a town or a nation abroad** (see *Photos abroad* above) are for its residents, whatever their rank: a town's for those whose account's Java or Bedrock name the Rulercraft map lists among its residents, in any case; a nation's for the residents of any of its towns. Azania's own towns are no town abroad, so living in one counts for nothing here. The world rank and staff set any. The server says so on every change: **Abroad photos** lets in only accounts of the world rank or with a Java or Bedrock name (`tryPictureAbroad`, which reads nothing, since Payload asks it of every signed-in visit to `/session`), and its hooks check the row itself on every create, change and delete, bulk deletes included (bulk changes are off; a row's town or nation is set once). Where someone lives is read from the world the server already holds, the shared keeper (`getWorld` in `src/lib/world.ts`: the one parse of the 5 MB marker file the world's routes and pages share, rebuilt only when the file is new), or the saved snapshot while the map is down, and Azania's towns from the database to leave them out (`src/access/abroad.ts`). It's read only for an actual change, by someone neither staff nor of the world rank, once per request: on a warm server a few milliseconds, on a cold one the marker file's read (a second or two), a handful of times a month. **Media** uploads are widened to the same people, an image of 4 MB at most, the world asked only of an upload itself.
  - Each account also has a **cartography** rank (Users → Azeegle Maps → Cartography; `src/maps/cartography.ts`, `pnpm test:cartography`), each taking in the one before: *None*; *Their own towns*, the towns they are mayor of and the towns they live in under their Java name or their Bedrock one (as the Rulercraft map lists the residents); *All of Azania's towns*, inside any town's claims; *International and outside bounds*, anywhere, national roads between towns and drawing abroad included. A rank is on top of what a resident may do anyway. A mayor always draws in their own towns, whatever their rank; editors and admins draw anywhere. Beside their name on the map it reads "draws anywhere", "draws in Azania's towns", "Mayor of GirlieTown" or "draws in Luixville".
  - **Diplomats** (Users → Azeegle Maps) and admins set Azania's stance toward other nations from their panels (see *Diplomacy* above).
  - Map views belong to whoever drew them and are for anyone who writes articles.
  - Every edit to a place, road or event keeps a version, so vandalism is one restore away.
- **Tiles:** the slippy map takes them straight from the Rulercraft map (`map.rulercraft.com`), as its own map does, so they cost the site nothing. Until December 2026 they came through the site's cache, and on 20 December a few readers panning about pulled 71,000 tiles through it: two thirds of that day's function CPU and nearly all its CDN requests (CLAUDE.md). Don't route them back through the site.
  - New building shows on Azeegle Maps as soon as the Rulercraft map draws it; the Rulercraft map itself often lags behind the game.
  - Ground the map hasn't drawn comes back from it as a transparent picture, and while the map is down its tiles don't come at all: either way the world's sheet shows through (`/maps/sheet.webp`, the whole world as one picture made from level 5, kept 6 hours at the CDN and in the browser). The browser makes the sheet from the level-5 tiles itself only if the server's hasn't come in 9 seconds (`leaflet/sheet.ts` → `WHOLE_WAIT_MS`); at 2.5 seconds, the first reader in each CDN region after a deploy or a quiet spell asked the tile route for up to 684 tiles.
  - The site's own tile route, `/maps/tiles/<map>/<level>/<column>/<row>.jpg`, is still there for what the browser can't take from the map: a tile reaching past a pole, whose void it clears, and the level-5 tiles the browser draws the sheet from when `/maps/sheet.webp` is slow (a canvas can read only its own site's pictures, and the Rulercraft map sends no CORS headers). The CDN keeps those an hour (levels 4 and 5 six hours, in the browser too) and goes on serving the last good one for a month while the map errors.
  - `/maps/status` says whether the map is answering.
- **Articles:** an article can name the towns, places and events it's about (*On Azeegle Maps* in the sidebar), and the nations, by name, abroad or not; a nation's page lists what was published about it. The article shows them as chips, in its paper's own hand, that open them on the map, and the town, place or event lists the article in return.

### Azeegle GovSec

Azeegle Gov's intelligence service, for Azania's leaders: where players
usually are and when, who they're seen with, how many of a nation are
on in each battle session, who visits a town, and what changed. All of it is
counted from the Rulercraft map's public feed, and all of it is about
in-game characters: never link a player to a person, a Discord account or a
place outside the game, and infer nothing about whoever is playing.

**The code is public; what it knows is not.** Reading it takes a clearance:
an admin gives one to an editor or resident under Users → *Azeegle GovSec*,
and nobody else can. An **analyst** reads about players, towns and nations
abroad, all of them or only the nations named; a **director** about Azania's
own residents and towns, too. Admins read everything; guests never anything. `clearanceOf` (`src/access/govsec.ts`) decides, on the server, from the
account as the database has it at that request, so a clearance taken away is
gone at once. Every page and route gets the report through `govsecFor`
(`src/lib/govsecReader.ts`), which cuts it down to what the reader is cleared
for (`reportFor`); anyone else gets a 404, and without a session cookie before
Payload (and so the database) starts. Answers are `private, no-store`. The
collections (`govsec-days`, and the global `govsec`) have no REST or GraphQL
at all, for admins either.

**The record** (`src/govsec/record.ts`, `src/lib/govsec.ts`). The watch reads
the live feed for who is online anyway; from that same reading it notes the
chunk each player stood in, six bytes a sighting, in Vercel's runtime cache,
and a run that has the database awake moves it there, as presence does. So
there's no schedule and no request of its own. Positions are kept 30 days;
after that only how often each player was seen that day, for 180. Outside the
battle sessions there's a reading every quarter of an hour, so a short trip
is missed, and a player the map hides isn't seen at all.

**The report** (`src/govsec/report.ts`) is worked out on such a run, at most
every three hours, and saved whole, so a reader costs one query. Each finding
says how many readings and days it rests on, and so how sure it is
(`sureOf`). When players are on, how many of a nation turn up at a battle
session and who has stopped coming are counted from the last 42 days of
[who was online](src/lib/presence.ts), which Azeegle Maps keeps for the war
view: it goes back further than the positions, and has those the map hides.
Whatever is of Azania's own is marked `ours` in the saved report, and only a
director gets to see it. A report of another shape than the code expects
(`REPORT_VERSION`) counts as none until the next is made. `pnpm test:govsec` checks the record, the findings and the
clearances.

**Reading it** (`src/components/govsec/`). `/govsec` is the briefing, who
usually turns up at each battle session, and a file for every player, town and
nation. It's rendered at each request with the reader's whole report in it, so
a file (`/govsec#player/…`, `#town/…`, `#nation/…`) opens without another
request but one: the battle record in a player's file is the one Azeegle Maps
shows everyone, from `/maps/fighters`, asked for when the first file opens and
served by the CDN. When and where are always said apart, each with its own
evidence, since someone hidden from the map has hours and no place. A director
has Azania's own on a page beside the briefing (`#azania`) and as a choice of
its own on the map, never in the lists of those abroad. Search ("/" or
Ctrl+K from anywhere on the page) also narrows by nation, by who's usually on
at the next session and by who went quiet, and two or three nations or players
can be set side by side (`#compare/nation/…/…`). The charts (`charts.tsx`,
`explore.tsx`, `Web.tsx`) are SVG drawn from the report's figures, worked out
in `figures.ts`, and answer to the pointer, a tap and the keyboard; one whose
figures a report lacks isn't drawn. A player's last three days are a line of
time to step along, drag or play (`Trail.tsx`), with a still map
beside it (`Sketch.tsx`): the live map's one picture of the world, quietened,
and, looked at closely, at most fifteen tiles straight from the Rulercraft map,
so no function runs for it; the names on it are of the towns the report itself
knows. It goes from sighting to sighting and never
between them: lines are straight joins, a teleport or a flight is dashed, and
where nobody looked there's none. Friends and opponents are told for the
nations together (`Relations.tsx`, worked out in `sides.ts`): who fights
side by side, who fights each other and whose players spend time together, with
a picture in which those who fight together stand together; a nation chosen
there, or opened as a file, has its own. A player's (`Ties.tsx`) begin with the
nations they fought for and against, then the people: company, sides in battle
and unclear, each with what it rests on, and two who fought each other before
they came to be of one nation apart from opponents. Being online at the same
time is only in a player's file, since it says nothing of friendship.
Gatherings and usual trips are in `Ground.tsx`, on the same still map: marks
that would lie on one another are one with a number, which looks closer, and
the one chosen opens on the live map. Azania's own can be at a
gathering abroad, where a director sees them marked. To anyone not cleared
`/govsec` is an unknown address, status and title included; an account that is
gets a link to it before its name in the government's masthead
(`src/components/site/AccountLink.tsx`), from the answer that brings the name.

On Azeegle Maps, GovSec is a layer over whatever is open there; it has no
selection of its own. `gate.tsx` is all that everyone's bundle carries: a
cleared account gets a button, and only when they first press it, a "From
GovSec" row, "Open file" on a player's card or "Look in GovSec's record" in the
search do the rest (`map.tsx`) and `/govsec/report` come, once, kept in the
page's memory and never polled. While the layer is open the address leaves out
where the map stands.

- What the layer shows follows the page: a nation's players on its page and its
  towns' (the town's own mark ringed), Azania's own on Azania's, for directors,
  and everyone abroad with nothing open. Where the report has nothing it says
  so and marks nobody. The key's menu of nations opens their pages.
- With the layer on, "From GovSec" stands first on the page, unfolded; without
  it, it's one row further down.
- A player's file, a list, a gathering or a route lies over the page, which
  stays as it was beneath. Close, Escape and the back button all return to it:
  the step in the history says only that something was over the page, never who
  or what. Selecting anything else puts it away.
- An hour chosen on the key marks where the map had each player at that hour,
  weighed by how often they're online then; whoever it hasn't shown is counted
  and listed, without a mark. The key turns the layer to gatherings or to usual
  routes, and, with a player's file open, to their trail or their trips
  (`ways.tsx`). On a phone it's one line until it's unfolded.
- The war view puts the layer aside until it's left.

What it adds a month, estimated: under two minutes of CPU, about 0.5 MB of
positions and at most 1 MB of towns by day in the database.

## Database adapters and migrations

`DATABASE_ADAPTER` selects the database:

- `sqlite` (the default): a local file (`DATABASE_URL=file:./azania.db`). In
  dev the schema is **pushed** automatically, with no migration files involved.
  If `pnpm dev` stops with "index … already exists" after a pull, the push
  couldn't add a link to a table you already had: move `azania.db` away and
  `pnpm seed` a new one.
- `postgres`: production (Neon). Schema changes are applied from **migration
  files** in `src/migrations/`. The production build applies them
  automatically; see [Deploying](#deploying-push-to-main).

> [!WARNING]
> **SQLite and Postgres are not interchangeable.** The two adapters generate
> different SQL, and SQLite dev mode never writes migration files, so a schema
> change that works locally doesn't exist for Postgres until you create its
> migration. **Every change to a collection, field or block schema needs a
> committed migration:**
>
> ```sh
> pnpm generate:types               # refresh src/payload-types.ts
> pnpm migrate:create my-change     # write src/migrations/<timestamp>_my_change.{ts,json}
> pnpm migrate:check                # confirm config and migrations agree
> git add src/migrations src/payload-types.ts && git commit
> ```
>
> `migrate:create` and `migrate:check` need **no database and no
> credentials**: they diff the config against the newest snapshot in
> `src/migrations/`, so they work anywhere, cloud sessions included. If you
> forget, the production build runs `migrate:check` and **fails the deploy**
> rather than shipping code whose tables don't exist yet.
>
> A migration that writes **content** uses plain SQL, naming only the columns
> there are at that point, or first checks for accounts and does nothing on a
> fresh database. The local API (`payload.find`, `payload.create` …) reads
> every column of *today's* schema, so on a fresh database it fails as soon as
> a later migration adds one.
>
> Content doesn't move between adapters. The SQLite file and the Postgres
> database are separate worlds; production content is written in the
> production admin panel.

> [!CAUTION]
> **Never point `.env` (and with it `pnpm dev`) at the production database.**
> Dev mode *pushes* schema straight into the database and stamps it as
> dev-managed. From then on, `payload migrate` only offers to drop everything
> and replay the migrations ("data loss will occur"). The Postgres adapter
> has `push` disabled in `payload.config.ts` as a guard, and the production
> build refuses to migrate a database that carries the dev stamp, telling you
> how to clear it. If that ever happens to a database whose tables match the
> committed migrations, remove the stamp in the Neon SQL editor:
> `DELETE FROM payload_migrations WHERE batch = -1;`

## Deploying: push to main

Deploying is `git push origin main`. Vercel's Git integration builds every
push to `main` with `pnpm vercel-build` (`scripts/vercel-build.mjs`), which on
a production build:

1. **checks migrations** (`pnpm migrate:check`): fails if the schema changed
   without a migration;
2. **migrates Neon** (`scripts/prepare-production-db.ts`): applies pending
   migrations from `src/migrations/`. On the very first deploy it also
   bootstraps the nation (see below);
3. **builds the site** (`pnpm build`), prerendering pages against the freshly
   migrated database.

If any step fails, the deployment fails and Vercel keeps serving the previous
one. Only `main` deploys: `vercel.json` turns off deployments for every other
branch, and the build script never writes to a database outside a production
build, so work on other branches never touches the production database. A
typical change looks like this:

```sh
git checkout main
git merge my-branch
pnpm typecheck && pnpm lint && pnpm migrate:check   # optional; the build checks migrations anyway
git push origin main                                 # → Vercel builds and deploys (a few minutes)
```

Public pages are rebuilt on their next visit after an article or page is
published, changed while published or taken down, or a context changes
(`src/hooks/refreshSite.ts`), and at the latest every half hour otherwise,
so content edits in the admin panel need no deploy. Each rebuild is server
compute, which Vercel's free plan meters (CLAUDE.md), hence not more often.
**A failing database never empties a page:** what a page reads goes through
`fromDatabase` (`src/lib/database.ts`), which throws when a read fails, and
Next keeps serving the page it has and tries again on a visit half a minute
later. Don't catch a read and carry on with nothing: that is taken for the
truth, and cached as a 404. Only a page with no copy to fall back on (not
opened since the deploy or the last change, or never cached, as the account
is) shows the error page. That goes for the papers' pages made since the
deploy too: an article is rendered on its first visit and kept, as long as
nothing in `[top]/[[...rest]]` reads the request (its query, headers or
cookies), which would take every page there out of the cache without a word.
That's why the archive, whose filters are in the query, has a route of its
own (`[top]/articles`). `pnpm build` still works without a database, with
empty pages; the production build sets `BUILD_NEEDS_DATABASE`, so there a
failed read fails the build and the last deployment stays up.
The site's navs ask `/session` who is signed in, which answers a visitor
without Payload's session cookie at once, without starting Payload (which
would wake the database).

### One-time setup

1. **Push `main` to GitHub** and make it the repository's default branch
   (GitHub → Settings → General → Default branch).
2. **Import the repository into Vercel** (Add New → Project). A project named
   `nation-of-azania` gets the address `https://nation-of-azania.vercel.app`.
   Nothing needs configuring: `vercel.json` pins the Next.js framework preset
   and the build command, and pnpm is detected from the lockfile. It also
   runs the server in **Frankfurt (`fra1`)**, beside the database (step 3):
   the admin asks the database dozens of things per page, and each one that
   crosses the Atlantic costs about 80 ms. (Vercel
   detects the preset only once, at import, and falls back to "Other" if
   the repository was empty then. "Other" publishes nothing but `public/`,
   so every page 404s; the pin rules that out.) Under Settings → Git,
   confirm the **production branch is `main`**.
3. **Add Postgres:** Storage → Create → **Neon** (from the Marketplace), in
   the region `vercel.json` names (`fra1`; change `regions` there if the
   database lives elsewhere), then connect it to the project. This sets
   `DATABASE_URL` for you. Any hosted
   Postgres works if you paste the connection string yourself.
4. **Add Blob storage:** Storage → Create → **Blob**, then connect it to the
   project. This sets `BLOB_READ_WRITE_TOKEN`. Uploads need it: without Blob
   they would land on Vercel's ephemeral disk and vanish, so the build refuses
   to run without the token.
5. **Set the remaining environment variables** (Settings → Environment
   Variables, scoped to **Production**):

   | Variable               | Value                                                          |
   | ---------------------- | -------------------------------------------------------------- |
   | `PAYLOAD_SECRET`       | a long random string (not your dev value)                      |
   | `DATABASE_ADAPTER`     | `postgres`                                                     |
   | `SEED_ADMIN_USERNAME`  | `IPaaat`: the first admin account                              |
   | `SEED_ADMIN_PASSWORD`  | a strong password, at least 12 characters                      |

   `DATABASE_URL` and `BLOB_READ_WRITE_TOKEN` come from steps 3 and 4.
   `NEXT_PUBLIC_SERVER_URL` is optional: it defaults to the project's
   production domain.
6. **Deploy:** redeploy from the Vercel dashboard, or push to `main`.

### First deploy

The first production build finds an empty database. It runs every migration,
then creates the **admin account** from `SEED_ADMIN_USERNAME` /
`SEED_ADMIN_PASSWORD`, the three **top-level contexts** and the **About
page**. International starts hidden from navigation; switch on its *Show in
navigation* when it's ready. Nothing
else: no demo accounts and no demo articles. From the second deploy on, the
bootstrap sees that accounts exist and does nothing, so you can delete
`SEED_ADMIN_PASSWORD` from Vercel once you've signed in at
`https://nation-of-azania.vercel.app/admin`.

Then create the other accounts in the admin panel (Users → Create New), for
example the Chancellor's, and give residents context grants where they should
write. Each person adds their byline profiles under Content → Profiles (a
role for the contexts they write in), and you can start writing.

### Discord announcements (optional)

The site can post each newly published article to a Discord channel: its
title, excerpt, byline with the author's head, a link, and the link preview
image, in the colour of its paper or style. It is off until a channel is set.

1. In Discord, open the channel's settings → *Integrations* → *Webhooks* →
   *New Webhook*, name it and give it an avatar (the crest suits the
   Gazette), and *Copy Webhook URL*.
2. In the admin panel, open **Settings → Discord** (admins only) and add a
   channel: a context and the webhook URL. A channel takes the articles of
   its context and everything below it, and the most specific one wins, so
   Government, the Times and GirlieTea can each have their own channel.
   *Announce new articles* switches everything off at once.

An article is announced once, when someone first publishes it; edits,
re-publishing, scripts and migrations never post, and articles published
before a channel was set are never announced later. A failed post is logged
and never blocks publishing (`src/lib/discord.ts`). Webhook URLs are
secrets (anyone holding one can post to its channel), so only admins can
read the settings. As a fallback, the environment variables
`DISCORD_WEBHOOK_<SLUG>` (e.g. `DISCORD_WEBHOOK_TIMES`) and
`DISCORD_WEBHOOK_URL` work too.

**Siege alerts** go to a channel of their own, set under *Siege alerts* on
the same page: a webhook, optionally a role to ping (its ID, with Discord's
Developer Mode on: *Server Settings → Roles → ⋯ → Copy Role ID*), what
besides a new siege against Azania to post (fighting starting at one, one
ending, the sieges Azania lays, its allies' sieges), and when the battle sessions are. A new webhook is checked with Discord
before it's saved, and saving a webhook or role posts a short note to the
channel, so you see at once that it works (`src/lib/siegeAlerts.ts`).

The watch (every five minutes, see *When the map is read*) holds the sieges
SiegeWar marks on the Rulercraft map against the last run's, recorded in
Azeegle Maps' settings, and tells each thing **once** (`src/lib/siegeWatch.ts`):

- **a siege laid** against one of Azania's towns (Azania's side as the map
  judges it: its town besieged, or Azania the defender), as soon as it shows
  on the map — its fire, from the moment the banner is placed, before any
  fighting — with the role pinged; and, if chosen, one Azania lays, pinging
  nobody;
- **an ally's siege**: one against a town of a nation set to *Allied* under
  Diplomacy, or, if chosen, one it lays (*Allies' sieges*: besieged, besieged
  or besieging, never). In green, said as an ally's ("Our ally The Balkan
  Kingdom is under siege at Santorini"); it pings the role only with *Ping
  for allies too*, and only for an ally besieged. Azania's own part comes
  first: an ally besieging Azania is Azania's siege. Fighting and the end
  follow the switches below, as for Azania's own;
- **fighting started** at one, if chosen: SiegeWar's crossed swords in place
  of the fire, once each battle session, the role pinged;
- **its end**, if chosen: its mark gone from the map in two readings minutes
  apart (the map restarting clears SiegeWar's marks for a moment, and ends
  nothing). SiegeWar marks a siege only while it's in progress and says
  nothing of how it ended, so the alert gives the siege as it stood when
  last seen.

A siege of a town of no nation is told as any other, but never pings the
role (asked for in the channel): Towny has no nation for the town, and
SiegeWar has it defend as itself ("Siege: Norway vs Freetown"); both must
say so, so a town whose nation merely couldn't be read still pings.

Each alert says **when to fight**, as Discord timestamps, which every
reader sees in their own time zone: the next battle session and the ones
after it the siege still has, or the one on now and until when (a siege's
mark says how long a running session has left). SiegeWar's session times
aren't on the map, so they're a setting, *Battle sessions start at* and
*In the time zone*: by default 12:00, 18:00 and 00:00 UTC, all year (19:00,
01:00 and 07:00 in Thai time). Rulercraft's #sieges channel bears it out:
each siege's result is posted the moment its last session ends, always on
the hour at 13:00, 19:00 or 01:00 UTC, before Europe's clocks went back on
25 October 2026 and after, so the server keeps UTC, not European time
(`scripts/test-sieges.ts` holds those results). Whenever the map shows a
session running, the
watch checks the times against it and says so under *Seen on the map*;
and the note saving the settings posts lists the sessions in the reader's
own time, for a quick look (`src/maps/sessions.ts`).

Each alert says the siege as the map's card does (sides, kind, sessions
fought, balance, banner, war chest, where the banner stands) and links to
the besieged town's page on Azeegle Maps with `?siege=…`, which opens the
siege's card at its banner. A siege is its town and its attacker; every
one is recorded even while the alerts are off, so switching them on never
tells old sieges as new, and the first run of all only learns what's
there. What Discord doesn't take is tried again on the next runs, for an
hour. `pnpm test:sieges` covers all of it without Discord.

### Custom domain, rollbacks and production commands

- **Moving to another address:** links, previews, feeds and the Discord
  posts take the project's production domain at build time, so they follow a
  new domain on the next deploy; `src/lib/address.ts` holds the rest. In this
  order:
  1. Add the domain and its `www` under Settings → Domains, `www` redirecting
     to the bare domain, and set the DNS records shown there. At Cloudflare,
     set them to *DNS only* (the grey cloud): Vercel advises against
     Cloudflare's proxy in front of it. Don't deploy until the domain is
     verified, since links would already name it.
  2. Set `MOVED_TO` in `src/lib/address.ts` to the domain, then push. The old
     `vercel.app` address then sends every page on, path and query kept. The
     API, `/maps/watch`, `/maps/sync` and `/maps/feed` go on answering there,
     because Vercel's scheduler follows no redirect. Pages already open at
     the old address go on working too. `pnpm test:address` checks it.
  3. Point the two cron-job.org jobs and `.github/workflows/watch.yml` at the
     new address. Nothing breaks if that waits.
  Everyone signs in once more, and the map's appearance and names settings
  start afresh, since browsers keep both by address. Keep the Vercel project's
  name: the old address, and so every old link, hangs on it. Articles keep
  their old address as their id in the RSS feeds, or Discord's RSS bots would
  post them all again.
- **Rollback:** Vercel's *Instant Rollback* swaps the code back, but it
  doesn't undo migrations, so prefer schema changes that only add (new
  collections, new optional fields): older code keeps working on top of them.
  Revert the commit and push to undo for good.
- **Ad-hoc production commands:** copy `.env.ship.example` to `.env.ship`
  (git-ignored) with the Neon `DATABASE_URL`, then run Payload CLI commands
  against production with `pnpm prod`, e.g. `pnpm prod migrate:status` or
  `pnpm prod run src/seed/verify.ts`. `.env` itself always stays on SQLite.

## Claude Code cloud sessions

The repo is ready for Claude Code cloud sessions (claude.ai/code). A
SessionStart hook in `.claude/settings.json` runs
`scripts/cloud-session-start.sh`, which installs dependencies from the
lockfile and fetches the Minecraft assets. It runs only when
`CLAUDE_CODE_REMOTE=true`, so local sessions skip it.

Configure the cloud environment like this:

- **Network access:** Trusted (the default). `registry.npmjs.org` and
  `raw.githubusercontent.com` are on its default list, and dev needs nothing
  else.
- **Environment variables:** none. Without them the app uses SQLite, a
  dev-only secret and the seed's demo accounts. **Never** add the production
  values (Neon `DATABASE_URL`, `BLOB_READ_WRITE_TOKEN`): every command in the
  session can read them, and dev mode against production Postgres breaks
  migrations (see [Database adapters](#database-adapters-and-migrations)).
  None are needed anyway: `pnpm migrate:create` and `pnpm migrate:check` work
  offline. To show a session an unpublished article, give it a
  [draft link](#draft-links).
- **Setup script:** pin the pnpm version from `packageManager`:

  ```sh
  #!/bin/bash
  set -euo pipefail
  npm install -g pnpm@11.11.0
  ```

Cloud sessions push to their own branches, which never deploy. Merge to
`main` locally and push when you're ready to deploy. The cloud GitHub proxy
rejects `gh pr create`; if you want a pull request, use the **Create PR**
button.

## Extending the CMS with custom blocks

Blocks are the intended extension point, and the 3D model block is the worked
example: every step below points at its real source. Adding your own block
takes five steps.

**1. Define the block schema** in `src/blocks/config.ts` and add it to the
`contentBlocks` array at the bottom of the file. This is the single source of
truth for both the admin UI form and the stored data:

```ts
export const Model3DBlock: Block = {
  slug: 'model3d',                    // becomes `blockType` in the stored JSON
  interfaceName: 'Model3DBlockType',  // generated TypeScript interface name
  fields: [
    { name: 'model', type: 'upload', relationTo: 'media' /* … */ },
    { name: 'caption', type: 'text' },
    { name: 'autoRotate', type: 'checkbox', defaultValue: true },
  ],
}

export const contentBlocks: Block[] = [/* …, */ Model3DBlock]
```

**2. Regenerate the types** so your block's interface appears in
`src/payload-types.ts`:

```sh
pnpm generate:types
```

Blocks inside rich text are stored as JSON, so adding one changes no table
and needs no migration. `pnpm migrate:check` confirms that.

**3. Build the React component** under `src/blocks/components/`. Components
receive the block's `fields` object as props. Write a **server component**
unless the block needs browser APIs. The Model3D block shows the pattern for
heavy client-side libraries (`src/blocks/components/Model3D/`): a server-safe
entry (`index.tsx`) renders the frame, a `'use client'` wrapper (`Client.tsx`)
loads the scene with `next/dynamic` and `ssr: false`, and all three.js imports
live only in `Scene.tsx`. That way three.js never runs on the server and never
ships to pages without the block:

```tsx
// src/blocks/components/Model3D/Client.tsx
'use client'
import dynamic from 'next/dynamic'

const Scene = dynamic(() => import('./Scene'), { ssr: false })
```

**4. Register the renderer** in the converter map in
`src/components/RichText.tsx`, keyed by the block's slug:

```tsx
const converters: JSXConvertersFunction<NodeTypes> = ({ defaultConverters }) => ({
  ...defaultConverters,
  blocks: {
    // …
    model3d: ({ node }) => <Model3DBlock {...node.fields} />,
    myblock: ({ node }) => <MyBlock {...node.fields} />,   // ← yours
  },
})
```

Give it a plain-HTML converter in `src/lib/feedHtml.ts` as well, for the
feeds (a block without one is left out of them). A block that holds rich
text of its own, as the Panel does (`content`, a `richText` field whose
editor offers the other blocks), gets its nested nodes drawn by the same
converters: the `panel` converter in `RichText.tsx` passes
`nodesToJSX({ nodes: content.root.children, parent: node })` to the
component as children, and the feed's does the same with `nodesToHTML`, so
a block inside a panel renders exactly as it does at the top level.

**5. Restart `pnpm dev`.** The admin editor UI for your block comes entirely
from the field schema in step 1, with no admin code needed.
`pnpm generate:importmap` is only required when you add **custom admin
components**, which plain blocks don't. When you do run it, the script passes
a placeholder Blob token, so the Blob upload handler always stays in the
import map. Without that handler, the production admin panel renders blank.

## Scripts

| Script                    | Does                                                        |
| ------------------------- | ----------------------------------------------------------- |
| `pnpm dev`                | Start the dev server (site + admin) at `localhost:3000`.    |
| `pnpm build`              | Production build.                                           |
| `pnpm start`              | Serve the production build.                                 |
| `pnpm vercel-build`       | Vercel's build: check migrations → migrate Neon (+ first-deploy bootstrap) → build. |
| `pnpm lint`               | ESLint.                                                     |
| `pnpm typecheck`          | `tsc --noEmit`.                                             |
| `pnpm test:business`      | The rules of Azeegle Business, and who may do what there.   |
| `pnpm test:books`         | Azeegle Pass's stamp books, and the companies' tours.       |
| `pnpm test:reviews`       | Reviews of places: checking in, writing, and who sees what. |
| `pnpm seed`               | Seed the local database with the demo nation (idempotent).  |
| `pnpm migrate:create <name>` | Write a Postgres migration for schema changes (offline). |
| `pnpm migrate:check`      | Fail if the schema changed without a migration (offline).   |
| `pnpm prod <args>`        | Any Payload CLI command against production via `.env.ship`, e.g. `pnpm prod migrate:status`. |
| `pnpm payload <cmd>`      | Payload CLI (`migrate`, `run <script>`, …).                 |
| `pnpm generate:types`     | Regenerate `src/payload-types.ts` from the config.          |
| `pnpm generate:importmap` | Regenerate the admin import map (custom admin components).  |
| `pnpm test:discord`       | Discord markdown parser tests.                              |
| `pnpm test:litematic`     | Litematica parser tests.                                    |
| `pnpm test:uvlock`        | Litematica texture UV-lock tests.                           |
| `pnpm test:sieges`        | Siege alert tests: what's told, once, and to whom.          |
| `pnpm test:beliefs`       | Towns' cultures and religions, and a nation's shares.       |
| `pnpm test:address`       | What follows the site's address: the redirect from its first one, and the feeds' ids. |
| `pnpm test:lists`         | Lists rendered down to players, and their changelog's sums. |
| `pnpm test:gazette`       | The Gazette's numbers, register and paragraphs (on the seeded development database). |
| `pnpm test:crowd`         | Which places show at each zoom: no pin on another, none lost zooming in, what's open always there, and the time two thousand take. |
| `pnpm test:map-press`     | What a press on the map catches: the room round a mark and a name, and the nearest in a crowd. |
| `pnpm test:press`         | Foreign press as every kind of account, through REST and GraphQL (on the seeded development database, or a local Postgres). |
| `pnpm test:curves`        | Map views' curved lines and the way their arrowheads point. |
| `pnpm test:spawn`         | The way to a spot: which town's spawn or outpost, and the walk. |

## Project layout

```
src/
├─ app/
│  ├─ (frontend)/       # public site: [top]/[[...rest]] serves every context, [top]/articles its archive; /login, /account, /preview, /draft
│  │  ├─ og/            # /og/<path>: link-preview cards (route + the TTFs they are set in)
│  │  ├─ feeds/         # /feeds/<path>: the RSS feeds, reached as /<path>/feed.xml and /feed.xml
│  │  ├─ mapclip/       # /mapclip?town=…: a clipping of the Rulercraft map, for the map block
│  │  └─ maps/          # Azeegle Maps: the map (layout), its pages (town/, place/, road/, event/), tiles/, status/, sync/
│  └─ (payload)/        # Payload admin UI + REST/GraphQL API routes
├─ access/              # role helpers and context grants (scope.ts)
├─ blocks/
│  ├─ config.ts         # the ten content-block schemas (single source of truth)
│  └─ components/       # React renderers for each block (Skin/, Model3D/ and Litematic/ load their viewers client-only)
├─ collections/         # Articles, Contexts, Pages, Profiles, Media, Users
├─ components/
│  ├─ RichText.tsx      # Lexical → React converter map (register new blocks here)
│  ├─ azeegle/          # the front page and the brand: the name, its alphabet, the symbol, the coast
│  ├─ designs/          # each design's views: gazette/, times/, international/, underground/
│  ├─ gazette/          # the Gazette: masthead, footer, the strip and its numbers, a decree's paragraphs, one stylesheet
│  ├─ maps/             # Azeegle Maps: the shell and scene, layers/ (plain SVG), leaflet/, globe/ (three.js, loaded when opened), panels/, editor/, still/ and embed/ (for the Map block)
│  ├─ og/               # link-preview cards, one per design, drawn with Satori
│  ├─ site/             # what the papers and the account pages share (crest, links, bylines, notices, …)
│  ├─ times/            # the Times: masthead, footer, stories, how a front page is composed
│  ├─ underground/      # the rebel press: its board, its papers and inks
│  └─ members/          # resident area (login form, header)
├─ contexts/            # designs and article types, the context tree
├─ press/               # foreign press: what a licence can be, and its limits (pure); the opening page's words
├─ gazette/             # the Gazette's record: numbers, what is in force, the register's search, how a text is laid out (pure)
├─ fields/              # shared fields: auto-generated slug, Java and Bedrock names
├─ lists/               # lists rendered down to players, and their changelog's sums (pure)
├─ lib/                 # site tree and routing, data helpers, live preview, Litematica parser, the Dynmap client (dynmap.ts), the towns sync (towns.ts), Azeegle Maps' reads (maps.ts), lists' changelog and sync (lists.ts) and the sanction lists' reads (sanctions.ts)
├─ maps/                # Azeegle Maps in code: geometry (geo.ts), the registries, icons, palette, addresses, time
├─ seed/                # pnpm seed (index.ts), first-deploy bootstrap, verify.ts, assets/
├─ migrations/          # Postgres migrations (pnpm migrate:create; commit these)
└─ payload.config.ts    # the Payload config: collections, adapters, storage
scripts/
├─ vercel-build.mjs           # Vercel's build command (migrate → build)
├─ prepare-production-db.ts   # migrations + first-deploy bootstrap against Neon
├─ check-migrations.ts        # schema ↔ migration drift check
├─ fetch-mc-assets.mjs        # downloads vanilla Minecraft textures (never committed)
├─ make-sample-glb.mjs        # regenerates the Lighthouse .glb
└─ cloud-session-start.sh     # Claude Code cloud session setup
media/                  # local dev uploads (gitignored; Blob in production)
```

---

Built for the Rulercraft roleplay community. Adapted from the Condoria CMS.
