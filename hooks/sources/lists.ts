// Your own open decisions: unticked checkboxes in Markdown files. Lines indented under a checkbox explain it.
import type { EngineInterface } from 'claude-code'

import type { Card } from '../../types'
import { decisionOf, linkOf, mark } from '../cards'
import { textOf } from '../files'
import type { Context, Reading } from './source'

const BOX = /^(\s*)[-*+] \[( |x|X)\] +(.+?)\s*$/
const FIELD = /^\s+(?:[-*+] +)?(About|Why now|Why|Option|Recommend|Recommended|Link|Urgent|O co chodzi|Dlaczego teraz|Dlaczego|Opcja|Polecam|Zalecenie|Pilne)\s*(?::\s*(.*?))?\s*$/i
const FIELDS: Record<string, 'about' | 'why' | 'option' | 'recommend' | 'link' | 'urgent'> = {
  about: 'about', 'o co chodzi': 'about',
  why: 'why', 'why now': 'why', dlaczego: 'why', 'dlaczego teraz': 'why',
  option: 'option', opcja: 'option',
  recommend: 'recommend', recommended: 'recommend', polecam: 'recommend', zalecenie: 'recommend',
  link: 'link', urgent: 'urgent', pilne: 'urgent',
}

/** Which lines are an example in a code block or commented out: a checkbox there is nobody's decision. */
function asleep(lines: readonly string[]): boolean[] {
  let fence = ''
  let isComment = false
  return lines.map(line => {
    const was = fence !== '' || isComment
    const mark = /^\s*(```|~~~)/.exec(line)?.[1] ?? ''
    if (!isComment && mark !== '' && (fence === '' || fence === mark)) fence = fence === '' ? mark : ''
    else if (fence === '') {
      const opens = line.lastIndexOf('<!--')
      const closes = line.lastIndexOf('-->')
      if (opens >= 0 || closes >= 0) isComment = opens > closes
    }
    return was || mark !== ''
  })
}

/** "Renew it -> nothing changes" */
const pair = (s: string) => {
  const [left = '', ...right] = s.split(/\s+(?:->|→|=>)\s+/)
  return { left: left.trim(), right: right.join(' ').trim() }
}

export const keyOf = (path: string, title: string) => `l:${mark(`${path}\n${title}`)}`

export function parseList(text: string, path: string, label: string): Card[] {
  const cards: Card[] = []
  let raw: Record<string, unknown> | null = null
  const flush = () => {
    const d = raw === null ? null : decisionOf(raw)
    if (raw === null || d === null) return
    const href = linkOf(raw.link)
    cards.push({
      ...d, key: keyOf(path, d.title), source: 'lists', urgency: raw.urgent === true ? 'now' : 'normal', label, since: 0, session: '', folder: '',
      links: href === '' ? [] : [{ label: href, href }], request: '', canClose: true,
    })
    raw = null
  }
  const lines = text.split(/\r?\n/)
  const isAsleep = asleep(lines)
  for (const [i, line] of lines.entries()) {
    if (isAsleep[i]) continue
    const box = BOX.exec(line)
    if (box) {
      flush()
      raw = box[2] === ' ' ? { title: box[3], options: [] } : null
      continue
    }
    const field = FIELD.exec(line)
    if (raw !== null && field) {
      const name = FIELDS[(field[1] ?? '').toLowerCase()]
      const value = field[2] ?? ''
      if (name === 'about' || name === 'why' || name === 'link') raw[name] = value
      else if (name === 'urgent') raw.urgent = true
      else {
        const { left, right } = pair(value)
        if (name === 'option') (raw.options as object[]).push({ choice: left, effect: right })
        else raw.recommend = { choice: left, reason: right }
      }
    } else if (/^\S/.test(line)) flush() // the text goes on without indent: the checkbox is over
  }
  flush()
  return cards
}

/** The text with the checkbox of this card ticked or unticked, null when it is not there. */
export function tick(text: string, path: string, key: string, isClosed: boolean): string | null {
  const lines = text.split('\n')
  const isAsleep = asleep(lines)
  const at = lines.findIndex((l, i) => {
    if (isAsleep[i]) return false
    const box = BOX.exec(l.replace(/\r$/, ''))
    return box !== null && (box[2] === ' ') === isClosed && keyOf(path, decisionOf({ title: box[3] })?.title ?? '') === key
  })
  if (at < 0) return null
  lines[at] = (lines[at] ?? '').replace(/\[[ xX]\]/, isClosed ? '[x]' : '[ ]')
  return lines.join('\n')
}

const nameOf = (path: string) => (path.split('/').at(-1) ?? path).replace(/\.(md|markdown|txt)$/i, '')

export async function readLists($: EngineInterface, { settings, place, texts }: Context): Promise<Reading> {
  const cards: Card[] = []
  const problems: string[] = []
  const normal = `${place.folder}/decisions.md`
  for (const path of settings.lists) {
    const text = await textOf($, path)
    // Nobody has to make the normal list; a list that the settings name should be there.
    if (text === null) {
      if (path !== normal) problems.push(texts.listMissing(path))
    } else cards.push(...parseList(text, path, path === normal ? texts.myList : nameOf(path)))
  }
  return { cards, problems }
}

export async function closeInList($: EngineInterface, { settings }: Context, key: string, isClosed: boolean): Promise<boolean> {
  for (const path of settings.lists) {
    for (let i = 0; i < 3; i += 1) {
      const stat = await $.fs.stat(path).catch(() => null)
      if (stat === null) break
      const next = tick(await $.fs.read(path), path, key, isClosed)
      if (next === null) break
      // Without a version nothing would protect an edit made at the same moment, so the file is left alone.
      if (stat.version === undefined) return false
      if ((await $.fs.write(path, next, { ifVersion: stat.version })).isSet) return true
    }
  }
  return false
}
