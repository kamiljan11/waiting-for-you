// Cards from your own programs: any script can put a JSON file into <Claude folder>/waiting-for-you/inbox and delete it when the matter is over.
import type { EngineInterface } from 'claude-code'

import type { Card } from '../../types'
import { decisionOf, linkOf, mark } from '../cards'
import { textOf } from '../files'
import type { Context, Reading } from './source'

const MAX_FILES = 50

/** The cards of one file (one object or a list), null when a card is not valid. */
export function parseFile(text: string, file: string, label: string): Card[] | null {
  let v: unknown
  try {
    v = JSON.parse(text.replace(/^\uFEFF/, ''))
  } catch {
    return null
  }
  const cards: Card[] = []
  for (const one of Array.isArray(v) ? v : [v]) {
    const d = decisionOf(one)
    if (d === null) return null
    const o = one as Record<string, unknown>
    const href = linkOf(o.link)
    const since = typeof o.since === 'string' ? Date.parse(o.since) : NaN
    cards.push({
      ...d,
      // Another text is another matter: a card you closed comes back when the program has something new to say.
      key: `i:${file}:${mark(JSON.stringify(d))}`,
      source: 'inbox',
      urgency: o.urgent === true ? 'now' : 'normal',
      label: typeof o.from === 'string' && o.from !== '' ? o.from.slice(0, 60) : label,
      since: Number.isNaN(since) ? 0 : since,
      session: '',
      folder: '',
      links: href === '' ? [] : [{ label: href, href }],
      request: '',
      canClose: true,
    })
  }
  return cards
}

export async function readInbox($: EngineInterface, { settings, place, texts }: Context): Promise<Reading> {
  if (!settings.inbox) return { cards: [], problems: [] }
  const folder = `${place.folder}/inbox`
  const entries = await $.fs.list(folder).catch(() => [])
  const files = entries.filter(f => f.kind === 'file' && f.name.endsWith('.json') && !f.name.startsWith('.')).map(f => f.name).sort().slice(0, MAX_FILES)
  const cards: Card[] = []
  const problems: string[] = []
  for (const file of files) {
    const text = await textOf($, `${folder}/${file}`).catch(() => '')
    if (text === null) continue // deleted since the listing
    const found = parseFile(text, file, texts.inbox)
    if (found === null) problems.push(texts.inboxBad(file))
    else cards.push(...found)
  }
  return { cards, problems }
}
