import type { DesignViews } from '../types'

import { Archive } from './Archive'
import { Article } from './Article'
import { DraftNote } from './DraftNote'
import { Home } from './Home'
import { Page } from './Page'
import { SanctionList } from './SanctionList'
import { Section } from './Section'
import { Shell } from './Shell'

export const gazette: DesignViews = { Shell, Home, Section, Archive, Article, Page, SanctionList, DraftNote }
