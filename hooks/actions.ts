// Everything that happens on a press or on the clock. Nothing here sends a message: an answer goes into the message box and the
// person presses Enter. The store is a plain file that another program could write, so it may hold a draft, never a decision.
import type { EngineInterface } from 'claude-code'

import type { Answer, Card, Person } from '../types'
import { holds, reopened, sorted, tomorrow, visible } from './cards'
import { placeOf, readSettings } from './settings'
import type { Settings } from './settings'
import { closeAt, readAll } from './sources'
import type { Context } from './sources/source'
import { PANE, changeView, getMe, getPerson, getSnapshot, setMe, setPerson, setSnapshot } from './state'
import { changeAsks, changePerson, readAsks, readPerson } from './store'
import { TEXTS } from './texts'
import type { Texts } from './texts'

async function contextOf($: EngineInterface): Promise<{ context: Context; isBroken: boolean }> {
  const place = await placeOf($)
  const { settings, isBroken } = await readSettings($, place)
  return { context: { settings, place, texts: TEXTS[settings.language], now: await $.clock.now() }, isBroken }
}

export async function settingsOf($: EngineInterface): Promise<Settings> {
  return (await contextOf($)).context.settings
}

export async function textsOf($: EngineInterface): Promise<Texts> {
  return TEXTS[(await getSnapshot($))?.language ?? (await contextOf($)).context.settings.language]
}

let last: Promise<unknown> = Promise.resolve()
/** Reads every source and hands this conversation the answers that wait for it. One look at a time, each with what is there when it starts. */
export function refresh($: EngineInterface): Promise<void> {
  const job = last.then(() => look($))
  last = job.catch(() => undefined)
  return job
}

async function look($: EngineInterface) {
  const { context, isBroken } = await contextOf($)
  const { settings, texts } = context
  const { cards, problems } = await readAll($, context)
  const next = { cards: sorted(cards), problems: isBroken ? [texts.settingsBroken, ...problems] : problems, language: settings.language, firstCards: settings.firstCards }
  let p = await readPerson($)
  const back = cards.filter(c => p.closed[c.key]?.isNoted === true).map(c => c.key)
  if (back.length > 0) p = await changePerson($, q => reopened(q, back))
  await setSnapshot($, next)
  await setPerson($, p)
  await setMe($, await $.session.id())
  await checkBox($)
  await deliver($, 'replace')
}

/** Answers this run of the mod put into the box -> since when they are not in it, 0 while they are. */
const placed = new Map<string, number>()
const GONE_MS = 50_000

/** An answer that is in the box by our books, but not in the box. */
async function checkBox($: EngineInterface) {
  const id = await $.session.id()
  const mine = (await getPerson($)).answers.filter(a => a.session === id && a.state === 'placed')
  if (mine.length === 0) return
  const { text } = await $.prompt.read()
  const now = await $.clock.now()
  const again: string[] = []
  const dropped: string[] = []
  for (const a of mine) {
    const since = placed.get(a.key)
    if (holds(text, a)) placed.set(a.key, 0)
    // The box does not live through a restart, the answer does: put it in again.
    else if (since === undefined) again.push(a.key)
    // Right after Enter the box is empty too, so it has to be gone for a while. Then the person cleared it, and the card comes back.
    else if (since === 0) placed.set(a.key, now)
    else if (now - since >= GONE_MS) dropped.push(a.key)
  }
  if (again.length > 0) await setState($, again, 'waiting')
  if (dropped.length > 0) await decide($, p => ({ ...p, answers: p.answers.filter(a => !dropped.includes(a.key)) }))
}

async function decide($: EngineInterface, fn: (p: Person) => Person): Promise<Person> {
  const p = await changePerson($, fn)
  await setPerson($, p)
  return p
}

let delivering: Promise<unknown> = Promise.resolve()
/** Puts the answers meant for this conversation into its message box. A box with text in it is touched only when the person asks (append). */
export function deliver($: EngineInterface, mode: 'replace' | 'append'): Promise<boolean> {
  // One after another: two presses at once must not add the same answer twice.
  const job = delivering.then(() => fill($, mode))
  delivering = job.catch(() => undefined)
  return job
}
async function fill($: EngineInterface, mode: 'replace' | 'append'): Promise<boolean> {
  const id = await $.session.id()
  const mine = (await getPerson($)).answers.filter(a => a.state === 'waiting' && a.session === id)
  if (mine.length === 0) return false
  const isEmpty = (await $.prompt.read()).text.trim() === ''
  if (!isEmpty && mode === 'replace') return false
  const text = mine.map(a => a.text).join('\n\n')
  const { isFilled } = await $.prompt.fill({ text: isEmpty ? text : `\n\n${text}`, mode })
  if (isFilled) {
    for (const a of mine) placed.set(a.key, 0)
    await setState($, mine.map(a => a.key), 'placed')
  }
  return isFilled
}

async function setState($: EngineInterface, keys: readonly string[], state: Answer['state']) {
  await decide($, p => ({ ...p, answers: p.answers.map(a => (keys.includes(a.key) ? { ...a, state } : a)) }))
}

export async function answer($: EngineInterface, c: Card, raw: string, isKeptHere: boolean) {
  const words = raw.replace(/\s+/g, ' ').trim().slice(0, 2000)
  if (words === '') return
  const t = await textsOf($)
  const id = await $.session.id()
  const isThere = c.session !== '' && c.session !== id && !isKeptHere
  const isAsker = c.session === id || isThere
  const effect = c.options.find(o => o.choice === raw)?.effect ?? ''
  const one: Answer = {
    key: c.key, session: isThere ? c.session : id, sessionName: isThere ? c.label : '', title: c.title,
    text: isAsker ? t.answerText(c.title, words) : t.hereText(c.title, c.about, words, effect),
    at: await $.clock.now(), state: 'waiting',
  }
  try {
    await decide($, p => ({ ...p, answers: [...p.answers.filter(a => a.key !== c.key), one] }))
  } catch {
    $.ui.toast(t.notSaved)
    return
  }
  if (isThere) $.ui.toast(t.savedToast(c.label))
  else $.ui.toast((await deliver($, 'replace').catch(() => false)) ? t.placedToast : t.boxBusy)
}

export async function takeBack($: EngineInterface, key: string) {
  await decide($, p => ({ ...p, answers: p.answers.filter(a => a.key !== key) }))
}

export async function putAgain($: EngineInterface, key: string) {
  const a = (await getPerson($)).answers.find(x => x.key === key)
  if (a === undefined) return
  if (holds((await $.prompt.read()).text, a)) {
    $.ui.toast((await textsOf($)).placedToast)
    return
  }
  await setState($, [key], 'waiting')
  if (!(await deliver($, 'replace'))) $.ui.toast((await textsOf($)).boxBusy)
}

/** The person sent a message: an answer that is in it is settled, and a question this conversation asked is answered. */
export async function settle($: EngineInterface, message: string) {
  const id = await $.session.id()
  const mine = (await readPerson($)).answers.filter(a => a.session === id)
  const sent = mine.filter(a => holds(message, a))
  // It was in the box and the person sent something else: not answered after all, so its card comes back.
  const answeredHere = Object.entries(await readAsks($)).filter(([, a]) => a.kind === 'question' && a.session === id).map(([key]) => key)
  // The same for an answer that still waits for a question the person has just answered here in other words.
  const dropped = mine.filter(a => (a.state === 'placed' || answeredHere.includes(a.key)) && !sent.includes(a)).map(a => a.key)
  if (dropped.length > 0) await decide($, p => ({ ...p, answers: p.answers.filter(a => !dropped.includes(a.key)) }))
  const cards = (await getSnapshot($))?.cards ?? []
  if (sent.length > 0) {
    const now = await $.clock.now()
    const sourceOf = (key: string) => cards.find(c => c.key === key)?.source ?? ''
    await decide($, p => ({
      ...p,
      answers: p.answers.filter(a => !sent.some(s => s.key === a.key)),
      closed: { ...p.closed, ...Object.fromEntries(sent.map(a => [a.key, { at: now, title: a.title, source: sourceOf(a.key) }])) },
    }))
    for (const a of sent) await tell($, sourceOf(a.key), a.key, true)
  }
  if (answeredHere.length > 0) await changeAsks($, asks => Object.fromEntries(Object.entries(asks).filter(([k]) => !answeredHere.includes(k))))
}

export async function later($: EngineInterface, c: Card) {
  const until = tomorrow(await $.clock.now())
  await decide($, p => ({ ...p, later: { ...p.later, [c.key]: until } }))
  $.ui.toast((await textsOf($)).laterToast)
}

export async function close($: EngineInterface, c: Card) {
  const now = await $.clock.now()
  await decide($, p => ({ ...p, closed: { ...p.closed, [c.key]: { at: now, title: c.title, source: c.source } } }))
  await tell($, c.source, c.key, true)
}

export async function undo($: EngineInterface, key: string) {
  const was = (await getPerson($)).closed[key]
  await decide($, p => ({
    ...p,
    later: Object.fromEntries(Object.entries(p.later).filter(([k]) => k !== key)),
    closed: Object.fromEntries(Object.entries(p.closed).filter(([k]) => k !== key)),
  }))
  if (was !== undefined) await tell($, was.source, key, false)
  await refresh($)
}

/** Lets the source note it where the matter lives (a ticked line in a list). Most sources have nothing to note. */
async function tell($: EngineInterface, name: string, key: string, isClosed: boolean) {
  const isNoted = await closeAt($, (await contextOf($)).context, name, key, isClosed).catch(() => false)
  if (isNoted === true && isClosed) await decide($, p => (p.closed[key] === undefined ? p : { ...p, closed: { ...p.closed, [key]: { ...p.closed[key], isNoted: true } } }))
  if (isNoted === false) $.ui.toast((await textsOf($)).notTicked)
}

/** A ready text in an empty message box; never sent, never over something the person is writing. */
export async function put($: EngineInterface, text: string) {
  const t = await textsOf($)
  if ((await $.prompt.read()).text.trim() !== '') $.ui.toast(t.boxBusy)
  else $.ui.toast((await $.prompt.fill({ text })).isFilled ? t.requestToast : t.boxFailed)
}

export async function copy($: EngineInterface, text: string, surface: Parameters<EngineInterface['ui']['copy']>[0]['surface']) {
  const t = await textsOf($)
  const { isCopied } = await $.ui.copy(surface === undefined ? { text } : { text, surface })
  $.ui.toast(isCopied ? t.copied : t.notCopied(text.slice(0, 200)))
}

/** The cards on the screen now raise no line above the message box any more. */
export async function markSeen($: EngineInterface) {
  const now = await getSnapshot($)
  if (now === null) return
  const keys = now.cards.map(c => c.key)
  const known = new Set((await getPerson($)).seen)
  if (keys.some(k => !known.has(k))) await decide($, p => ({ ...p, seen: keys }))
}

export async function open($: EngineInterface): Promise<boolean> {
  const { isPlaced } = await $.ui.open({ id: PANE, title: (await textsOf($)).title })
  if (isPlaced) await markSeen($).catch(() => undefined)
  return isPlaced
}

export async function setBandOff($: EngineInterface, isBandOff: boolean) {
  await decide($, p => ({ ...p, isBandOff }))
}

export async function flip($: EngineInterface, list: 'open' | 'hereKeys', key: string) {
  await changeView($, v => ({ ...v, [list]: v[list].includes(key) ? v[list].filter(k => k !== key) : [...v[list], key] }))
}

/** What waits, in one sentence, '' for nothing. For the line above the message box only new cards count, and no guesses of ours (`low`). */
export async function sentence($: EngineInterface, isBand: boolean): Promise<string> {
  const now = await getSnapshot($)
  const p = await getPerson($)
  if (now === null || (isBand && p.isBandOff)) return ''
  const cards = visible(now.cards, p, await getMe($), await $.clock.now()).filter(c => !isBand || (c.urgency !== 'low' && !p.seen.includes(c.key)))
  return cards.length === 0 ? '' : TEXTS[now.language].band(cards.length, cards[0]?.title ?? '')
}
