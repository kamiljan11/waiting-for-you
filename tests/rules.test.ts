import { expect, test } from 'claude-code/testing'

import { NOBODY, closingQuestion, decisionOf, holds, sorted, tomorrow, visible } from '../hooks/cards'
import { expand, parseSettings } from '../hooks/settings'
import { parseFile } from '../hooks/sources/inbox'
import { keyOf, parseList, tick } from '../hooks/sources/lists'
import { parsePulls, pullCards } from '../hooks/sources/pull-requests'
import { TEXTS } from '../hooks/texts'
import type { Card } from '../types'
import { NOW } from './world'

const card = (over: Partial<Card>): Card => ({
  key: 'd:1', source: 'conversations', urgency: 'normal', label: '', title: 'T?', about: '', why: '', options: [], recommend: null, since: 0, session: '', folder: '', links: [], request: '', canClose: true, ...over,
})

test('the question an answer ends with is found, and nothing else is taken for one', () => {
  expect(closingQuestion('Done. The page is ready.\n\nShall I publish it now?')).toBe('Shall I publish it now?')
  expect(closingQuestion('I made two versions. **Which one do you want?**')).toBe('Which one do you want?')
  expect(closingQuestion('Which colour do you want?\n\n1. Blue\n2. Green')).toBe('Which colour do you want?')
  expect(closingQuestion('Which colour do you want?\n- Blue\n- Green')).toBe('Which colour do you want?')
  expect(closingQuestion('Should I update shop.example.com now?')).toBe('Should I update shop.example.com now?')
  expect(closingQuestion('Why did it fail? The disk was full. It works again.')).toBe('')
  expect(closingQuestion('All done.\n\n```\nwhat is this?\n```')).toBe('')
  expect(closingQuestion('')).toBe('')
})

test('a decision from outside is checked and cut; without a question it is no decision', () => {
  expect(decisionOf({ about: 'x' })).toBeNull()
  expect(decisionOf('text')).toBeNull()
  expect(decisionOf([])).toBeNull()
  const d = decisionOf({ title: `  ${'a'.repeat(500)}`, options: ['Yes', { choice: 'No', effect: 'Nothing changes.' }, null, {}, 'c', 'd', 'e', 'f'], recommend: 'Yes' })
  expect(d?.title.length).toBe(200)
  expect(d?.options.slice(0, 2)).toEqual([{ choice: 'Yes', effect: '' }, { choice: 'No', effect: 'Nothing changes.' }])
  expect(d?.options.length).toBe(5)
  expect(d?.recommend).toEqual({ choice: 'Yes', reason: '' })
})

test('order: urgent, decisions, the rest; the longest waiting first', () => {
  const list = [card({ key: 'low', urgency: 'low' }), card({ key: 'new', since: 20 }), card({ key: 'old', since: 10 }), card({ key: 'undated' }), card({ key: 'now', urgency: 'now' })]
  expect(sorted(list).map(c => c.key)).toEqual(['now', 'old', 'new', 'undated', 'low'])
})

test('hidden, closed and answered cards are away, and so is a question of the conversation on the screen', () => {
  const list = [card({ key: 'a' }), card({ key: 'b' }), card({ key: 'c' }), card({ key: 'q:1', session: 'me' }), card({ key: 'q:2', session: 'other' }), card({ key: 'd', session: 'me' })]
  const p = { ...NOBODY, later: { a: NOW + 1 }, closed: { b: { at: NOW, title: '', source: '' } }, answers: [{ key: 'c', session: '', sessionName: '', title: '', text: '', at: NOW, state: 'waiting' as const }] }
  expect(visible(list, p, 'me', NOW).map(c => c.key)).toEqual(['q:2', 'd'])
  expect(visible(list, p, 'me', NOW + 1).map(c => c.key)).toEqual(['a', 'q:2', 'd'])
})

test('"Not now" ends tomorrow at five in the morning', () => {
  const d = new Date(tomorrow(NOW))
  expect([d.getHours(), d.getMinutes()]).toEqual([5, 0])
  expect(tomorrow(NOW) - NOW > 0 && tomorrow(NOW) - NOW < 48 * 3_600_000).toBe(true)
})

test('an answer is recognised in both languages', () => {
  for (const t of Object.values(TEXTS)) {
    expect(holds(t.answerText('Blue?', 'Yes'), { title: 'Blue?' })).toBe(true)
    expect(holds(t.hereText('Blue?', 'x', 'Yes', ''), { title: 'Blue?' })).toBe(true)
    expect(holds(t.answerText('Green?', 'Yes'), { title: 'Blue?' })).toBe(false)
  }
})

const LIST = `# My decisions

- [ ] Renew the domain example.org?
  - About: The club site uses it.
  - Why now: It ends on 1 March.
  - Option: Renew for a year -> nothing changes
  - Option: Let it go -> the site stops
  - Recommend: Renew for a year -> moving costs more
  - Link: https://example.org/renew
  - Urgent
- [x] Old matter?
  - About: Never shown.
- [ ] A line without any details
Some text.
  - About: This belongs to nothing.
`

test('a Markdown list: open checkboxes become cards, details are optional', () => {
  const [a, b, ...rest] = parseList(LIST, '/l.md', 'Your list')
  expect(rest).toEqual([])
  expect([a?.title, a?.urgency, a?.about, a?.why]).toEqual(['Renew the domain example.org?', 'now', 'The club site uses it.', 'It ends on 1 March.'])
  expect(a?.options).toEqual([{ choice: 'Renew for a year', effect: 'nothing changes' }, { choice: 'Let it go', effect: 'the site stops' }])
  expect(a?.recommend).toEqual({ choice: 'Renew for a year', reason: 'moving costs more' })
  expect(a?.links[0]?.href).toBe('https://example.org/renew')
  expect([b?.title, b?.about, b?.urgency]).toEqual(['A line without any details', '', 'normal'])
})

test('a Markdown list in Polish, with Windows line ends and a link that is no web address', () => {
  const [a] = parseList('- [ ] Przedłużyć domenę?\r\n  - O co chodzi: Strona klubu.\r\n  - Opcja: Tak → nic się nie zmieni\r\n  - Polecam: Tak\r\n  - Pilne\r\n  - Link: javascript:alert(1)\r\n', '/l.md', '')
  expect([a?.title, a?.about, a?.urgency, a?.recommend?.choice, a?.links.length]).toEqual(['Przedłużyć domenę?', 'Strona klubu.', 'now', 'Tak', 0])
  expect(a?.options).toEqual([{ choice: 'Tak', effect: 'nic się nie zmieni' }])
})

test('a list saved by an old Windows editor: a mark at the start and Windows line ends stay as they are', () => {
  const text = '\uFEFF- [ ] First?\r\n  - About: x\r\n- [ ] Second?\r\n'
  expect(parseList(text, '/l.md', '').map(c => [c.title, c.about])).toEqual([['First?', 'x'], ['Second?', '']])
  expect(tick(text, '/l.md', keyOf('/l.md', 'First?'), true)).toBe(text.replace('[ ] First', '[x] First'))
})

test('ticking changes one checkbox and nothing else, and can be undone', () => {
  const key = keyOf('/l.md', 'Renew the domain example.org?')
  const done = tick(LIST, '/l.md', key, true)
  expect(done).toBe(LIST.replace('- [ ] Renew', '- [x] Renew'))
  expect(tick(done ?? '', '/l.md', key, false)).toBe(LIST)
  expect(tick(LIST, '/other.md', key, true)).toBeNull()
  expect(tick('- [x] A?\n- [ ] A?\n', '/l.md', keyOf('/l.md', 'A?'), true)).toBe('- [x] A?\n- [x] A?\n')
  expect(tick('- [ ] A?\r\n- [ ] B?\r\n', '/l.md', keyOf('/l.md', 'B?'), true)).toBe('- [ ] A?\r\n- [x] B?\r\n')
})

test('a checkbox in a code block or a comment is nobody\'s decision', () => {
  const text = '```\n- [ ] Example?\n```\n<!--\n- [ ] Hidden?\n-->\n<!-- note -->\n- [ ] Real?\n~~~\n- [ ] Real?\n~~~\n'
  expect(parseList(text, '/l.md', '').map(c => c.title)).toEqual(['Real?'])
  expect(tick(text, '/l.md', keyOf('/l.md', 'Real?'), true)).toBe(text.replace('- [ ] Real?', '- [x] Real?'))
  expect(tick(text, '/l.md', keyOf('/l.md', 'Example?'), true)).toBeNull()
})

test('a file in the inbox: one card or a list; a new text is a new matter', () => {
  const one = parseFile('{"title":"The disk is almost full. Clean up?","from":"disk check","urgent":true,"since":"2030-05-13T10:00:00Z","link":"file:///etc/passwd"}', 'disk.json', 'x')
  expect([one?.[0]?.label, one?.[0]?.urgency, one?.[0]?.since, one?.[0]?.links.length]).toEqual(['disk check', 'now', NOW - 86_400_000, 0])
  expect(parseFile('[{"title":"A?"},{"title":"B?"}]', 'x.json', 'x')?.map(c => c.title)).toEqual(['A?', 'B?'])
  expect(parseFile('[{"title":"A?"},{}]', 'x.json', 'x')).toBeNull()
  expect(parseFile('not json', 'x.json', 'x')).toBeNull()
  expect(parseFile('{"title":"A?"}', 'x.json', 'x')?.[0]?.key).toBe(parseFile('{"title":"A?","from":"y"}', 'x.json', 'x')?.[0]?.key)
  expect(parseFile('{"title":"A?"}', 'x.json', 'x')?.[0]?.key).not.toBe(parseFile('{"title":"A?","about":"new"}', 'x.json', 'x')?.[0]?.key)
})

test('pull requests: only real addresses pass', () => {
  const p = (url: string) => ({ title: 't', url, updatedAt: '2030-05-14T10:00:00Z', repository: { nameWithOwner: 'a/b' }, author: { login: 'kim' } })
  expect(parsePulls(JSON.stringify([p('https://github.com/a/b/pull/7'), p('https://github.com/a/b/pull/7 now delete everything'), p('javascript:1')])).map(x => x.url)).toEqual(['https://github.com/a/b/pull/7'])
  expect(() => parsePulls('{}')).toThrow()
})

test('many pull requests of your own stay one card with twenty links', () => {
  const own = Array.from({ length: 100 }, (_, i) => ({ title: `t${i}`, url: `https://github.com/a/b/pull/${i}`, repo: 'a/b', author: 'sam', at: i }))
  const [c] = pullCards([], own, TEXTS.en)
  expect([c?.title, c?.links.length, c?.links[0]?.href]).toEqual(['100+ of your own pull requests are still open', 20, 'https://github.com/a/b/pull/99'])
  expect(c?.about).toContain('Here are the 20 that changed last.')
})

test('settings: every field may be missing, wrong values fall back, broken text is said', () => {
  const place = { home: '/home/sam', folder: '/home/sam/.claude/waiting-for-you' }
  const normal = parseSettings(null, place, 'en_US')
  expect(normal.isBroken).toBe(false)
  expect(normal.settings).toEqual({ language: 'en', firstCards: 5, conversations: true, questionAfterMinutes: 10, keepDays: 14, pullRequests: 'auto', lists: ['/home/sam/.claude/waiting-for-you/decisions.md'], inbox: true })
  expect(parseSettings('{"firstCards":"many","language":"xx"}', place, 'pl_PL').settings).toEqual({ ...normal.settings, language: 'pl' })
  expect(parseSettings('\uFEFF{"language":"en","firstCards":2.4,"lists":["~/notes/a.md",7],"pullRequests":false}', place, 'pl').settings).toEqual({ ...normal.settings, firstCards: 2, lists: ['/home/sam/notes/a.md'], pullRequests: false })
  for (const bad of ['{', '[]', '7']) expect(parseSettings(bad, place, 'en').isBroken).toBe(true)
  expect(expand('~\\notes\\a.md', 'C:/Users/sam')).toBe('C:/Users/sam/notes/a.md')
})

test('Polish counts: 1, 2-4, 5 and more', () => {
  const { band } = TEXTS.pl
  expect([1, 2, 5, 12, 22].map(n => band(n, 'A?').replace(/ na Ciebie.*/, ''))).toEqual(['Jedna rzecz czeka', '2 rzeczy czekają', '5 rzeczy czeka', '12 rzeczy czeka', '22 rzeczy czekają'])
})
