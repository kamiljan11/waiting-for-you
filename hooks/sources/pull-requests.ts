// Open pull requests on GitHub, asked through the program `gh` with your own sign-in. The only source that uses the network.
import type { EngineInterface } from 'claude-code'

import type { Card } from '../../types'
import { DAY } from '../cards'
import type { Texts } from '../texts'
import type { Context, Reading } from './source'

const EVERY_MS = 10 * 60_000
const MAX = 100
/** So many of your own are listed; more would fill the panel and the message box. */
const LISTED = 20
/** `gh help exit-codes` */
const NOT_SIGNED_IN = 4

export type Pull = { title: string; url: string; repo: string; author: string; at: number }
/** What the last good look gave (okAt), and how the last one went (at, state); shared by all conversations, so ten open windows ask GitHub once. */
type Held = { at: number; okAt: number; state: 'ok' | 'none' | 'failed'; reviews: Pull[]; own: Pull[] }

const URL = /^https:\/\/[a-z0-9.-]+\/[\w.-]+\/[\w.-]+\/pull\/\d+$/i

export function parsePulls(stdout: string): Pull[] {
  const v: unknown = JSON.parse(stdout)
  if (!Array.isArray(v)) throw new Error('not a list')
  return v.flatMap((p: { title?: unknown; url?: unknown; updatedAt?: unknown; repository?: { nameWithOwner?: unknown }; author?: { login?: unknown } }) =>
    typeof p.url === 'string' && URL.test(p.url)
      ? [{ title: String(p.title ?? ''), url: p.url, repo: String(p.repository?.nameWithOwner ?? ''), author: String(p.author?.login ?? ''), at: Date.parse(String(p.updatedAt)) || 0 }]
      : [])
}

/** A macOS app started from the Dock does not know Homebrew's folders. */
const PROGRAMS = ['gh', '/opt/homebrew/bin/gh', '/usr/local/bin/gh']

async function search($: EngineInterface, gh: string, who: string): Promise<{ code: number; pulls: Pull[] }> {
  const { exitCode, stdout } = await $.process.run(
    [gh, 'search', 'prs', '--state=open', '--draft=false', who, `--limit=${MAX}`, '--json', 'title,url,updatedAt,repository,author'],
    { env: { GH_PROMPT_DISABLED: '1', NO_COLOR: '1' }, timeoutMs: 20_000 },
  )
  return { code: exitCode, pulls: exitCode === 0 ? parsePulls(stdout) : [] }
}

async function look($: EngineInterface, now: number, before: Held | undefined): Promise<Held> {
  // No answer is not "nothing": what was known stays for a day.
  const kept = before !== undefined && now - before.okAt < DAY ? before : { okAt: 0, reviews: [], own: [] }
  const unknown = { ...kept, at: now }
  let gh = ''
  for (const program of PROGRAMS) {
    if (gh === '') gh = await $.process.run([program, '--version'], { timeoutMs: 20_000 }).then(() => program, () => '')
  }
  if (gh === '') return { ...unknown, state: 'none' }
  try {
    const reviews = await search($, gh, '--review-requested=@me')
    if (reviews.code === NOT_SIGNED_IN) return { ...unknown, state: 'none' }
    const own = await search($, gh, '--author=@me')
    return reviews.code === 0 && own.code === 0 ? { at: now, okAt: now, state: 'ok', reviews: reviews.pulls, own: own.pulls } : { ...unknown, state: 'failed' }
  } catch {
    return { ...unknown, state: 'failed' }
  }
}

/** The title of somebody else's pull request is shown, but never put into the message box: only its address is. */
export function pullCards(reviews: readonly Pull[], own: readonly Pull[], t: Texts): Card[] {
  const base = { source: 'pull-requests', why: '', options: [], recommend: null, session: '', folder: '', canClose: false }
  const cards: Card[] = reviews.map(p => ({
    ...base, key: `p:${p.url}`, urgency: 'normal', label: p.repo || t.pullsLabel, title: p.title, about: t.reviewAbout(p.author, p.repo), why: t.reviewWhy,
    since: p.at, links: [{ label: p.title, href: p.url }], request: t.reviewRequest(p.url),
  }))
  if (own.length > 0) {
    const newest = [...own].sort((a, b) => b.at - a.at).slice(0, LISTED)
    cards.push({
      ...base, key: 'p:own', urgency: 'low', label: t.pullsLabel, title: t.ownTitle(own.length === MAX ? `${MAX}+` : `${own.length}`),
      about: own.length > LISTED ? `${t.ownAbout} ${t.ownListed(LISTED)}` : t.ownAbout, since: Math.min(...own.map(p => p.at)),
      links: newest.map(p => ({ label: `${p.title} (${p.repo})`, href: p.url })), request: t.ownRequest(newest.map(p => p.url).join(' ')),
    })
  }
  return cards
}

export async function readPullRequests($: EngineInterface, { settings, texts, now }: Context): Promise<Reading> {
  if (settings.pullRequests === false) return { cards: [], problems: [] }
  let held = (await $.store.get('pulls')) as Held | undefined
  if (held === undefined || now - held.at >= EVERY_MS || held.at > now) {
    // Claimed before asking, so that other conversations do not ask at the same time.
    if (held !== undefined) await $.store.set('pulls', { ...held, at: now })
    held = await look($, now, held)
    await $.store.set('pulls', held)
  }
  const problems =
    held.state === 'failed' ? [texts.pullsFailed]
    : held.state === 'none' && settings.pullRequests === true ? [texts.pullsNoProgram]
    : []
  return { cards: pullCards(held.reviews, held.own, texts), problems }
}
