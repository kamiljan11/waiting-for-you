// Pure rules: which cards show, in what order, and what the texts of an answer are. No access to files or the engine here.
import type { Answer, Ask, Card, Option, Person, Urgency } from '../types'
import { cut } from './texts'

export const DAY = 86_400_000
const RANK: Record<Urgency, number> = { now: 0, normal: 1, low: 2 }

export const NOBODY: Person = { later: {}, closed: {}, seen: [], answers: [], isBandOff: false }

/** A short stable mark of a text (not for security): the same words give the same mark. */
export function mark(text: string): string {
  let h = 5381
  for (let i = 0; i < text.length; i += 1) h = ((h * 33) ^ text.charCodeAt(i)) >>> 0
  return h.toString(16).padStart(8, '0')
}

/** Urgent first, then decisions, then the rest; the longest waiting first within each. */
export const sorted = (cards: readonly Card[]) =>
  [...cards].sort((a, b) => RANK[a.urgency] - RANK[b.urgency] || (a.since || Infinity) - (b.since || Infinity))

/** The cards the person still has to look at. A question that stands in this very conversation is on the screen already. */
export const visible = (cards: readonly Card[], p: Person, me: string, now: number) => {
  const answered = new Set(p.answers.map(a => a.key))
  return cards.filter(c => (p.later[c.key] ?? 0) <= now && p.closed[c.key] === undefined && !answered.has(c.key) && !(c.key.startsWith('q:') && c.session === me))
}

/** The matter is asked again: nothing the person did with it before counts any more. */
export const reopened = (p: Person, keys: readonly string[]): Person => {
  const without = <T>(o: Record<string, T>) => Object.fromEntries(Object.entries(o).filter(([k]) => !keys.includes(k)))
  return { ...p, closed: without(p.closed), later: without(p.later), seen: p.seen.filter(k => !keys.includes(k)) }
}

/** Tomorrow at 5:00 local time. */
export function tomorrow(now: number): number {
  const d = new Date(now)
  d.setDate(d.getDate() + 1)
  d.setHours(5, 0, 0, 0)
  return d.getTime()
}

const FENCE = /^(```|~~~)[\s\S]*?^\1.*$/gm
const LIST_LINE = /^\s*([-*•]|\d+[.)]|[a-z][.)])\s/i

/** The question an answer ends with, '' for none. A list of choices may follow the question. */
export function closingQuestion(answer: string): string {
  const blocks = answer.replace(FENCE, '').split(/\n\s*\n/).map(b => b.trim()).filter(b => b !== '')
  let last = blocks.pop() ?? ''
  while (blocks.length > 0 && last.split('\n').every(l => LIST_LINE.test(l))) last = blocks.pop() ?? ''
  const lines = last.split('\n')
  while (lines.length > 1 && LIST_LINE.test(lines.at(-1) ?? '')) lines.pop()
  const line = (lines.at(-1) ?? '').replace(/[*_`]/g, '').trim()
  if (!/\?["”')\]]*$/.test(line)) return ''
  const question = /(?:^|[.!?:;]\s+)([^.!?]*(?:[.](?=\S)[^.!?]*)*\?["”')\]]*)$/.exec(line)?.[1] ?? line
  return cut(question.trim(), 200)
}

const text = (v: unknown, max: number) => (typeof v === 'string' ? cut(v.replace(/\s+/g, ' ').trim(), max) : '')

/** The fields of a decision as somebody else wrote them (Claude, a program, a file): checked and cut, null without a question. */
export function decisionOf(v: unknown): Pick<Ask, 'title' | 'about' | 'why' | 'options' | 'recommend'> | null {
  if (typeof v !== 'object' || v === null || Array.isArray(v)) return null
  const o = v as Record<string, unknown>
  const title = text(o.title, 200)
  if (title === '') return null
  const options: Option[] = (Array.isArray(o.options) ? o.options : [])
    .map(x => (typeof x === 'string' ? { choice: text(x, 120), effect: '' } : { choice: text((x as Option | null)?.choice, 120), effect: text((x as Option | null)?.effect, 300) }))
    .filter(x => x.choice !== '')
    .slice(0, 5)
  const r = o.recommend as { choice?: unknown; reason?: unknown } | string | undefined | null
  const choice = text(typeof r === 'string' ? r : r?.choice, 120)
  return {
    title,
    about: text(o.about, 800),
    why: text(o.why, 400),
    options,
    recommend: choice === '' ? null : { choice, reason: typeof r === 'string' ? '' : text(r?.reason, 400) },
  }
}

export const linkOf = (v: unknown) => (typeof v === 'string' && /^https?:\/\/[^\s]+$/.test(v) ? v : '')

/** Whether a sent message holds this answer; the words after the question may have been changed. */
export const holds = (message: string, a: Pick<Answer, 'title'>) => message.includes(`“${a.title}”`) || message.includes(`„${a.title}”`)
