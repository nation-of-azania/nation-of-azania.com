import type { DesignViews } from '../types'

import { Archive } from './Archive'
import { Article } from './Article'
import { Home } from './Home'
import { Page } from './Page'
import { Section } from './Section'
import { Shell } from './Shell'

export const underground: DesignViews = { Shell, Home, Section, Archive, Article, Page }
