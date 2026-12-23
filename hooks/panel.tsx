// The panel itself.
import type { EngineInterface } from 'claude-code'

import type { Answer, Card } from '../types'
import { answer, close, copy, flip, later, put, putAgain, refresh, takeBack, undo } from './actions'
import { visible } from './cards'
import { changeView, getMe, getPerson, getSnapshot, getView } from './state'
import { TEXTS } from './texts'
import type { Texts } from './texts'

type Ui = ReturnType<EngineInterface['ui']['resolve']>
type Look = { ui: Ui; t: Texts; id: string; now: number }

function drawCard($: EngineInterface, { ui, t, id, now }: Look, c: Card, isOpen: boolean, isKeptHere: boolean) {
  const { Box, Button, Input, Link, Text } = ui
  const isElsewhere = c.session !== '' && c.session !== id
  const isThere = isElsewhere && !isKeptHere
  const canAnswer = c.request === ''
  const label = c.since === 0 ? c.label : `${c.label} · ${t.since(now - c.since)}`
  return (
    <Box key={`card:${c.key}`} flexDirection="column" gap={1} borderStyle="round" borderColor={c.urgency === 'now' ? 'warning' : 'promptBorder'} paddingX={1}>
      <Box flexDirection="column">
        {c.urgency === 'now' ? <Text bold color="warning" wrap="wrap">{`${t.urgent} · ${label}`}</Text> : <Text dimColor wrap="wrap">{label}</Text>}
        <Text bold wrap="wrap">{c.title}</Text>
      </Box>
      {c.about !== '' && <Text wrap="wrap">{c.about}</Text>}
      {c.why !== '' && <Text wrap="wrap"><Text bold>{t.why}</Text>{c.why}</Text>}
      {c.options.map((o, i) => (
        <Box key={`option:${i}`} flexDirection="column">
          <Box flexDirection="row"><Button key={`say:${c.key}:${i}`} variant={o.choice === c.recommend?.choice ? 'primary' : 'secondary'} label={o.choice} onPress={() => answer($, c, o.choice, isKeptHere)} /></Box>
          {o.effect !== '' && <Text wrap="wrap">{o.effect}</Text>}
        </Box>
      ))}
      {c.recommend !== null && <Text wrap="wrap"><Text bold>{t.recommend(c.recommend.choice)}</Text>{c.recommend.reason}</Text>}
      {canAnswer && (
        <Box flexDirection="column">
          <Input key={`own:${c.key}`} label={t.ownWords} placeholder={t.ownWordsHint} submitLabel={t.send} onSubmit={words => void answer($, c, words, isKeptHere).catch(() => undefined)} />
          <Text dimColor wrap="wrap">{isThere ? t.goesThere(c.label) : t.goesHere}</Text>
        </Box>
      )}
      <Box flexDirection="row" flexWrap="wrap" gap={1}>
        {canAnswer
          ? <Button key={`explain:${c.key}`} label={t.explain} onPress={() => put($, t.explainText(c.title, c.about))} />
          : <Button key={`ask:${c.key}`} variant="primary" label={t.askClaude} onPress={() => put($, c.request)} />}
        {canAnswer && isElsewhere && <Button key={`here:${c.key}`} label={isKeptHere ? t.answerThere : t.answerHere} onPress={() => flip($, 'hereKeys', c.key)} />}
        <Button key={`later:${c.key}`} label={t.later} onPress={() => later($, c)} />
        {c.canClose && <Button key={`close:${c.key}`} label={t.close} onPress={() => close($, c)} />}
        {(isElsewhere || c.links.length > 0) && <Button key={`more:${c.key}`} plain dimColor label={isOpen ? t.lessDetails : t.details} onPress={() => flip($, 'open', c.key)} />}
      </Box>
      {isOpen && (
        <Box flexDirection="column">
          {isElsewhere && <Text dimColor wrap="wrap">{`${t.conversation}${c.label} (${c.session})`}</Text>}
          {isElsewhere && c.folder !== '' && <Text dimColor wrap="wrap">{`${t.folder}${c.folder}`}</Text>}
          {isElsewhere && <Box flexDirection="row"><Button key={`command:${c.key}`} label={t.copyCommand} onPress={e => copy($, `claude --resume ${c.session}`, e.surface)} /></Box>}
          {c.links.map(l => <Link key={l.href} href={l.href} label={t.open(l.label)} />)}
        </Box>
      )}
    </Box>
  )
}

function drawAnswer($: EngineInterface, { ui, t, id }: Look, a: Answer) {
  const { Box, Button, Text } = ui
  const isHere = a.session === id
  const name = a.sessionName || t.noName
  const status = a.state === 'placed' ? (isHere ? t.placedHere : t.placedThere(name)) : isHere ? t.waitingHere : t.waitingThere(name)
  return (
    <Box key={`answer:${a.key}`} flexDirection="column">
      <Text wrap="wrap">{a.text}</Text>
      <Text dimColor wrap="wrap">{status}</Text>
      <Box flexDirection="row" flexWrap="wrap" gap={1}>
        {isHere && <Button key={`again:${a.key}`} label={t.putAgain} onPress={() => putAgain($, a.key)} />}
        {!isHere && <Button key={`copy:${a.key}`} label={t.copyAnswer} onPress={e => copy($, a.text, e.surface)} />}
        <Button key={`back:${a.key}`} plain dimColor label={t.takeBack} onPress={() => takeBack($, a.key)} />
      </Box>
    </Box>
  )
}

export async function drawPanel($: EngineInterface, ui: Ui) {
  const { Box, Button, Text } = ui
  const data = await getSnapshot($)
  if (data === null) return <Text dimColor>{TEXTS.en.reading}</Text>
  const t = TEXTS[data.language]
  const p = await getPerson($)
  const v = await getView($)
  const now = await $.clock.now()
  const look: Look = { ui, t, id: await getMe($), now }
  const cards = visible(data.cards, p, look.id, now)
  const shown = v.isAll ? cards : cards.slice(0, data.firstCards)
  const hidden = data.cards.filter(c => (p.later[c.key] ?? 0) > now)
  const today = new Date(now).toDateString()
  const closed = Object.entries(p.closed).filter(([, c]) => new Date(c.at).toDateString() === today)
  return (
    <Box flexDirection="column" gap={1}>
      <Text wrap="wrap">{cards.length === 0 ? t.nothing : cards.length <= data.firstCards ? t.few : t.many(cards.length)}</Text>
      {/* Above the cards: "nothing waits" must not be read before "I could not look". */}
      {data.problems.map((line, i) => <Text key={`problem:${i}`} color="warning" wrap="wrap">{line}</Text>)}
      {shown.map(c => drawCard($, look, c, v.open.includes(c.key), v.hereKeys.includes(c.key)))}
      {cards.length > data.firstCards && (
        <Box flexDirection="row"><Button key="all" label={v.isAll ? t.onlyFirst : t.rest(cards.length - data.firstCards)} onPress={() => changeView($, w => ({ ...w, isAll: !w.isAll }))} /></Box>
      )}

      {p.answers.length > 0 && <Text bold>{t.answered}</Text>}
      {p.answers.map(a => drawAnswer($, look, a))}

      {closed.length > 0 && <Text bold>{t.closedToday}</Text>}
      {closed.map(([key, c]) => (
        <Box key={`closed:${key}`} flexDirection="row" flexWrap="wrap" gap={1}>
          <Text dimColor wrap="wrap">{c.title}</Text>
          <Button key={`undo:${key}`} plain dimColor label={t.undo} onPress={() => undo($, key)} />
        </Box>
      ))}

      {hidden.length > 0 && <Button key="hidden" plain dimColor label={t.hidden(hidden.length, v.isHidden)} onPress={() => changeView($, w => ({ ...w, isHidden: !w.isHidden }))} />}
      {v.isHidden && hidden.map(c => (
        <Box key={`hidden:${c.key}`} flexDirection="row" flexWrap="wrap" gap={1}>
          <Text dimColor wrap="wrap">{c.title}</Text>
          <Button key={`undo:${c.key}`} plain dimColor label={t.bringBack} onPress={() => undo($, c.key)} />
        </Box>
      ))}
      <Box flexDirection="row"><Button key="refresh" plain dimColor label={t.refresh} onPress={() => refresh($)} /></Box>
    </Box>
  )
}
