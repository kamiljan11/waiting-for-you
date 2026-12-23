// Decisions Claude put on the panel with its `card` tool, and questions its answers ended with. Both lie in the mod's own store.
import type { EngineInterface } from 'claude-code'

import { DAY } from '../cards'
import { readAsks } from '../store'
import type { Context, Reading } from './source'

export async function readConversations($: EngineInterface, { settings, texts, now }: Context): Promise<Reading> {
  if (!settings.conversations) return { cards: [], problems: [] }
  const cards = Object.entries(await readAsks($))
    .filter(([, a]) => now - a.at < settings.keepDays * DAY && (a.kind === 'decision' || now - a.at >= settings.questionAfterMinutes * 60_000))
    .map(([key, a]) => ({
      key,
      source: 'conversations',
      urgency: a.isUrgent ? ('now' as const) : a.kind === 'question' ? ('low' as const) : ('normal' as const),
      label: a.sessionName || texts.noName,
      title: a.title,
      about: a.kind === 'question' ? texts.questionAbout : a.about,
      why: a.kind === 'question' ? texts.questionWhy : a.why,
      options: a.options,
      recommend: a.recommend,
      since: a.at,
      session: a.session,
      folder: a.folder,
      links: [],
      request: '',
      canClose: true,
    }))
  return { cards, problems: [] }
}
