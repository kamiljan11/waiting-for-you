// waiting-for-you: one panel with everything in Claude Code that waits for your decision.
// No model call of its own. The only program it runs is `gh` (pull requests), and that is the only use of the network.
import type { EngineInterface, Register } from 'claude-code'

import type { Ask } from '../types'
import { deliver, markSeen, open, refresh, sentence, setBandOff, settingsOf, settle, takeBack, textsOf } from './actions'
import { DAY, closingQuestion, decisionOf, mark, reopened } from './cards'
import { drawPanel } from './panel'
import { getMe, getPerson } from './state'
import { changeAsks, changePerson, readAsks, readPerson } from './store'

export const EVERY_MS = 60_000

const TOOL = `Puts a decision that only the user can make on their "waiting for you" panel, where it stays until they answer, even after this conversation is closed.
Use action "add" whenever you stop and need a decision, an approval or an answer from the user, and also ask in your reply as usual. Do not use it for a question they will answer in passing, for progress or for a summary.
Write for somebody who does not know the project's details and has not read this conversation: plain words, no file names, codes or abbreviations in the title, at most 12 words in it. Write in the language the user writes in.
Never put passwords, keys or other secrets on a card.
Use action "close" with the id as soon as the user has decided, here or anywhere else, or when the matter is over.
The result never says what else is on the panel.`

const string = (description: string) => ({ type: 'string', description })
const SCHEMA = {
  type: 'object',
  properties: {
    action: { type: 'string', enum: ['add', 'close', 'open_panel'], description: 'open_panel only when the user asks to see the panel' },
    title: string('add: the question itself, ending with a question mark'),
    about: string('add: one or two sentences: what this is'),
    why: string('add: what stands still or is lost without an answer'),
    options: {
      type: 'array',
      maxItems: 5,
      items: { type: 'object', properties: { choice: string('a short answer, up to 6 words'), effect: string('what happens then') }, required: ['choice', 'effect'] },
    },
    recommend: { type: 'object', properties: { choice: string('exactly one of the choices'), reason: string('why') }, required: ['choice', 'reason'] },
    urgent: { type: 'boolean', description: 'add: true only when waiting until tomorrow does harm' },
    id: string('close: the id that "add" returned'),
  },
  required: ['action'],
  additionalProperties: false,
}

const nameOf = (folder: string) => folder.split(/[/\\]/).filter(Boolean).at(-1) ?? ''

/** The name the conversation has in the list, when the engine told it. */
let title = ''
/** Whether the person's own message started the turn that runs now. */
let isTheirTurn = false

async function ask($: EngineInterface, key: string, kind: Ask['kind'], d: Pick<Ask, 'title' | 'about' | 'why' | 'options' | 'recommend'>, isUrgent: boolean) {
  const session = await $.session.id()
  const folder = await $.session.root()
  const at = await $.clock.now()
  const project = nameOf(folder)
  const sessionName = title === '' ? project : `${project}: ${title}`
  const { keepDays } = await settingsOf($)
  const isClosed = (await readPerson($)).closed[key] !== undefined
  await changeAsks($, asks => {
    // Asked twice, it has waited since the first time, unless that matter was over.
    const first = asks[key]?.at ?? 0
    return { ...asks, [key]: { ...d, kind, session, sessionName, folder, at: isClosed || at - first >= keepDays * DAY ? at : first, isUrgent } }
  })
  if (isClosed) await changePerson($, p => reopened(p, [key]))
}

export const register: Register = on => {
  on('session.start', async ($, e, next) => {
    const started = await next(e)
    const t = await textsOf($)
    await $.command.register({ name: 'waiting', description: t.command, argumentHint: '[off|on]' })
    // An engine without tools still has the panel, the lists and the questions at the end of answers.
    if ((await settingsOf($)).conversations)
      await $.tool.register({ name: 'card', title: t.title, description: TOOL, inputSchema: SCHEMA, isDeferred: false, isConcurrencySafe: true }).catch(() => undefined)
    // Reading the sources never holds up the start.
    $.clock.after(0, () => void refresh($).catch(() => undefined))
    $.clock.every(EVERY_MS, () => void refresh($).catch(() => undefined))
    return started
  })

  on('classic.UserPromptSubmit', async ($, e, next) => {
    title = e.session_title?.trim().slice(0, 60) ?? title
    return next(e)
  })

  // Answered here without a permission dialog: a card changes nothing outside the panel.
  on('tool.call', { tool: 'mcp__waiting-for-you__card' }, async ($, e) => {
    const input = e as { agentId?: string } & Record<string, unknown>
    if (input.agentId !== undefined) return { deny: 'Only the main conversation puts cards on the panel. Report the open decision to it instead.' }
    const id = await $.session.id()
    if (input.action === 'open_panel') {
      if (!isTheirTurn) return { deny: 'The panel opens only when the user asks for it.' }
      await refresh($)
      return { result: (await open($)) ? 'The panel is open.' : 'There is no room for the panel here. Tell the user that they can type /waiting.' }
    }
    if (input.action === 'close') {
      const key = String(input.id)
      if ((await readAsks($))[key]?.session !== id) return { deny: 'This conversation has no card with that id.' }
      await changeAsks($, asks => Object.fromEntries(Object.entries(asks).filter(([k]) => k !== key)))
      await takeBack($, key)
      await refresh($)
      return { result: 'The card is off the panel.' }
    }
    const d = input.action === 'add' ? decisionOf(input) : null
    if (d === null) return { deny: 'action must be "add" with a title, "close" with an id, or "open_panel".' }
    const key = `d:${mark(`${id}\n${d.title}`)}`
    await ask($, key, 'decision', d, input.urgent === true)
    await refresh($)
    return { result: `The card is on the panel. Its id is ${key}. Close it when the user has decided.` }
  })

  on('command.run', { command: 'waiting' }, async ($, e) => {
    const word = (e.args ?? '').trim().toLowerCase()
    const t = await textsOf($)
    if (word === 'off' || word === 'on') {
      await setBandOff($, word === 'off')
      return { text: word === 'off' ? t.bandOff : t.bandOn, isTextDisplayOnly: true }
    }
    await refresh($)
    if (await open($)) return { text: t.opened, isTextDisplayOnly: true }
    return { text: (await sentence($, false)) || t.nothing, isTextDisplayOnly: true }
  })

  on('prompt.submit', async ($, e, next) => {
    const kind = e.origin.kind
    // `sdk` is the host's own turn: a person's message where something draws, a script's under `claude -p`.
    isTheirTurn = kind === 'composer' || kind === 'bridge' || (kind === 'sdk' && (await $.session.surfaces()).length > 0)
    if (isTheirTurn && !e.text.startsWith('/')) {
      const message = e.text
      // After the message is on its way: it is never held up or changed.
      $.clock.after(0, () => void settle($, message).then(() => refresh($)).catch(() => undefined))
    }
    return next(e)
  })

  on('turn.complete', async ($, e, next) => {
    const result = await next(e)
    if (e.agentId !== undefined) return result
    isTheirTurn = false
    if (e.reason !== 'answer' || (await $.session.surfaces()).length === 0) return result
    const { conversations, keepDays } = await settingsOf($)
    if (!conversations) return result
    const question = closingQuestion(e.answer)
    const d = decisionOf({ title: question })
    if (d === null) return result
    const id = await $.session.id()
    // An open card of this conversation most likely asks the same thing.
    const { closed } = await readPerson($)
    const now = await $.clock.now()
    const hasCard = Object.entries(await readAsks($)).some(([key, a]) => a.kind === 'decision' && a.session === id && closed[key] === undefined && now - a.at < keepDays * DAY)
    if (!hasCard) await ask($, `q:${mark(`${id}\n${question}`)}`, 'question', d, false).catch(() => undefined)
    return result
  })

  on('ui.render', { component: 'AbovePrompt' }, async ($, e, next) => {
    if (e.props.hasSurvey) return next(e)
    const id = await getMe($)
    const mine = (await getPerson($)).answers.filter(a => a.session === id)
    const line = await sentence($, true)
    if (mine.length === 0 && line === '') return next(e)
    const { Box, Button, Text } = $.ui.resolve(e)
    const t = await textsOf($)
    return (
      <Box flexDirection="column">
        {mine.some(a => a.state === 'placed') && <Text wrap="wrap">{t.bandPlaced}</Text>}
        {mine.some(a => a.state === 'waiting') && (
          <Box flexDirection="row" flexWrap="wrap" gap={1}>
            <Text wrap="wrap">{t.bandWaiting}</Text>
            <Button key="add" label={t.add} onPress={() => deliver($, 'append').then(() => undefined)} />
          </Box>
        )}
        {line !== '' && (
          <Box flexDirection="row" flexWrap="wrap" gap={1}>
            <Button key="open" plain label={line} onPress={() => open($).then(() => undefined)} />
            <Button key="hide" plain dimColor label={t.hide} onPress={() => markSeen($)} />
          </Box>
        )}
        {await next(e)}
      </Box>
    )
  })

  on('ui.render', { component: 'Pane', requestId: 'waiting-for-you' }, async ($, e) => drawPanel($, $.ui.resolve(e)))
}
