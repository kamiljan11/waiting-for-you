// The list of sources. A new source is one more line in `readAll`, and one in `closeAt` if it can note that a matter is closed.
import type { EngineInterface } from 'claude-code'

import { readConversations } from './conversations'
import { readInbox } from './inbox'
import { closeInList, readLists } from './lists'
import { readPullRequests } from './pull-requests'
import type { Context, Reading } from './source'

/** Runs once a minute in every open conversation. A source that throws is named on the panel; the others go on. */
export async function readAll($: EngineInterface, c: Context): Promise<Reading> {
  const all: Reading = { cards: [], problems: [] }
  const add = async (name: string, reading: Promise<Reading>) => {
    try {
      const { cards, problems } = await reading
      all.cards.push(...cards)
      all.problems.push(...problems)
    } catch {
      all.problems.push(c.texts.sourceFailed(name))
    }
  }
  await add('conversations', readConversations($, c))
  await add('lists', readLists($, c))
  await add('inbox', readInbox($, c))
  await add('pull-requests', readPullRequests($, c))
  // The engine refuses a drawing that holds the same card twice.
  return { cards: [...new Map(all.cards.toReversed().map(card => [card.key, card])).values()].toReversed(), problems: all.problems }
}

/** The person closed a card or took that back. Resolves whether it is noted where the matter lives, null when the source has nothing to note. */
export async function closeAt($: EngineInterface, c: Context, source: string, key: string, isClosed: boolean): Promise<boolean | null> {
  if (source === 'lists') return closeInList($, c, key, isClosed)
  return null // the panel remembers it
}
