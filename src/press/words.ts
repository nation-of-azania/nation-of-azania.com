import { bullets, heading, paragraph, root, text, BOLD } from '../seed/lexical'

/**
 * Azeegle News as it is opened, in the Government's words: by the content
 * migration in production and by the seed in development. From then on its
 * words are edited in the publishing desk, not here.
 */

export const AZEEGLE_NEWS = {
  name: 'Azeegle News',
  slug: 'news',
  design: 'hub',
  tagline: 'The news from everywhere we look.',
} as const

/** The page to point someone to who asks whether they may write here. */
export const WHO_MAY_WRITE = { title: 'Who may write in Azania', slug: 'who-may-write' } as const

export const whoMayWriteContent = () =>
  root(
    paragraph(
      'Azania reads a great deal, and most of it after it’s printed. This page says who may publish here, where, and what they answer for when they do.',
    ),
    heading('Azania’s own papers'),
    paragraph(
      'The Government Gazette and the Azanian Times are written by Azania’s own people, and by nobody else. The Gazette speaks for the Government. The Times speaks for itself.',
    ),
    heading('The Guest Column'),
    paragraph(
      'The one exception. The Times now and then invites a writer from another nation to its Guest Column, which is marked as such. It can’t be applied for. An invitation covers the column, and no other part of the paper.',
    ),
    heading('Press from other nations'),
    paragraph(
      'A press firm from another nation may appear in Azeegle News once the Government of Azania has given it a licence. There are two ways, and a firm chooses one:',
    ),
    bullets(
      [text('With Azeegle: ', BOLD), 'its articles stand in its nation’s branch of Azeegle News. The branch is Azeegle’s, and opens with its first article.'],
      [text('On its own website: ', BOLD), 'Azeegle News links to its articles there.'],
    ),
    paragraph(
      'Each article and each link says which firm it is from. It speaks for that firm: not for Azania, not for Azeegle and not for the firm’s nation.',
    ),
    heading('Applying for a licence', 'h3'),
    bullets(
      [text('Have an account. ', BOLD), 'Accounts are given by invitation: ask one of Azania’s admins, and say which player you play as, since a licence is given to a player.'],
      [text('Apply. ', BOLD), 'Give the firm’s name, its nation, where it publishes, what it will cover and who runs it. One firm to an account.'],
      [text('Wait for the decision. ', BOLD), 'You’ll find it on your account page, with the reason if the answer is no.'],
    ),
    heading('What a firm answers for', 'h3'),
    paragraph(
      'Everything it publishes. Nobody reads it first: an article or a link is up the moment the firm publishes it, and so is a change to one. Each time, whoever publishes confirms one thing: that it says nothing negative about Azeegle directly.',
    ),
    paragraph(
      'The page behind a link belongs to the firm and may change. The firm answers for that, too.',
    ),
    paragraph('A firm may disagree with Azania. The Government takes something down, and says why, if it:'),
    bullets(
      ['goes after a player, or gives away anything private about one;'],
      ['states as fact what the firm has made up;'],
      ['passes itself off as an official notice, or as one of Azania’s own papers;'],
      ['calls for harm to anyone, or gives away what would help an attack.'],
    ),
    heading('If a licence ends', 'h3'),
    bullets(
      [text('Refused: ', BOLD), 'nothing is published. The firm is told why.'],
      [text('Suspended: ', BOLD), 'nothing new is published. What was already up stays up, under a notice.'],
      [text('Withdrawn: ', BOLD), 'the firm’s articles and links are taken down. It keeps its texts as drafts.'],
    ),
    heading('What writing here doesn’t do'),
    paragraph(
      'Neither an invitation nor a licence makes anyone Azanian. It gives no residence, no office and no say in Azania’s affairs, and it isn’t a step towards any of them.',
    ),
  )
