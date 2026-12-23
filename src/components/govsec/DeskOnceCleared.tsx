'use client'

import dynamic from 'next/dynamic'

/**
 * The desk, by way of an import of its own: a stylesheet the page imports is
 * linked from its 404 as well, which would tell /govsec from an address that
 * isn't there. This way it comes only with the desk itself.
 */
export const DeskOnceCleared = dynamic(() => import('./Desk').then((module) => module.Desk))
