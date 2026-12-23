// The one settings file: <Claude folder>/waiting-for-you/settings.json. Every field may be left out, and so may the file.
import type { EngineInterface } from 'claude-code'

import { textOf } from './files'

export type Settings = {
  language: 'en' | 'pl'
  /** Cards shown before "Show the rest". */
  firstCards: number
  conversations: boolean
  /** A question at the end of an answer becomes a card after this many minutes without your reply. */
  questionAfterMinutes: number
  /** A card from a conversation goes away after this many days. */
  keepDays: number
  /** auto: only when the `gh` program is there and signed in, and silent when it is not. */
  pullRequests: 'auto' | boolean
  /** Markdown files with your own open decisions. */
  lists: string[]
  inbox: boolean
}

export type Place = { home: string; folder: string }

/** Where the settings, the list and the inbox live: next to Claude Code's own settings, on every system. */
export async function placeOf($: EngineInterface): Promise<Place> {
  // Windows sets USERPROFILE; macOS and Linux set HOME.
  const home = slashes((await $.env.get('USERPROFILE')) ?? (await $.env.get('HOME')) ?? '')
  const own = slashes((await $.env.get('CLAUDE_CONFIG_DIR')) ?? '')
  return { home, folder: `${own || `${home}/.claude`}/waiting-for-you` }
}

const slashes = (path: string) => (/^[a-z]:[\\/]|^\\\\/i.test(path) ? path.replace(/\\/g, '/') : path).replace(/\/+$/, '')

export const expand = (path: string, home: string) => slashes(path.replace(/^~(?=[/\\]|$)/, home))

const number = (v: unknown, low: number, high: number, normal: number) =>
  typeof v === 'number' && Number.isFinite(v) ? Math.min(high, Math.max(low, Math.round(v))) : normal
const flag = (v: unknown, normal: boolean) => (typeof v === 'boolean' ? v : normal)

export function parseSettings(text: string | null, place: Place, systemLanguage: string): { settings: Settings; isBroken: boolean } {
  let raw: Record<string, unknown> = {}
  let isBroken = false
  if (text !== null) {
    try {
      const v: unknown = JSON.parse(text.replace(/^\uFEFF/, ''))
      if (typeof v === 'object' && v !== null && !Array.isArray(v)) raw = v as Record<string, unknown>
      else isBroken = true
    } catch {
      isBroken = true
    }
  }
  const wanted = raw.language === 'en' || raw.language === 'pl' ? raw.language : systemLanguage
  return {
    isBroken,
    settings: {
      language: /^pl/i.test(wanted) ? 'pl' : 'en',
      firstCards: number(raw.firstCards, 1, 50, 5),
      conversations: flag(raw.conversations, true),
      questionAfterMinutes: number(raw.questionAfterMinutes, 0, 24 * 60, 10),
      keepDays: number(raw.keepDays, 1, 365, 14),
      pullRequests: typeof raw.pullRequests === 'boolean' ? raw.pullRequests : 'auto',
      lists: Array.isArray(raw.lists) ? raw.lists.filter(p => typeof p === 'string' && p !== '').map(p => expand(p as string, place.home)) : [`${place.folder}/decisions.md`],
      inbox: flag(raw.inbox, true),
    },
  }
}

async function systemLanguage($: EngineInterface): Promise<string> {
  const fromEnv = (await $.env.get('LC_ALL')) || (await $.env.get('LC_MESSAGES')) || (await $.env.get('LANG'))
  if (fromEnv) return fromEnv
  // Windows, and a macOS app started from the Dock, have none of these.
  return typeof Intl === 'undefined' ? 'en' : Intl.DateTimeFormat().resolvedOptions().locale
}

export async function readSettings($: EngineInterface, place: Place) {
  // A file that cannot be read counts as a broken one: the panel says so and goes on with the normal settings.
  const text = await textOf($, `${place.folder}/settings.json`).catch(() => '')
  return parseSettings(text, place, await systemLanguage($))
}
