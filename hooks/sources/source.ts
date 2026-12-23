// What a source gets and what it returns. See docs/WRITE-A-SOURCE.md.
import type { Card } from '../../types'
import type { Place, Settings } from '../settings'
import type { Texts } from '../texts'

export type Context = { settings: Settings; place: Place; texts: Texts; now: number }

/** `problems`: sentences for the person. "I could not look" must never read as "nothing waits". */
export type Reading = { cards: Card[]; problems: string[] }
