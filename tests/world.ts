// The computer the mod runs on, made of plain values: files, the store, the message box, programs. All names here are invented.
import { mock } from 'claude-code/testing'
import type { Engine } from 'claude-code/testing'
import type { On } from 'claude-code'

// The test kit has it, its types do not say so.
declare const setTimeout: (run: () => void, ms: number) => unknown

export const NOW = Date.parse('2030-05-14T10:00:00Z')
export const HOUR = 3_600_000
export const ME = 'aaaa1111-0000-4000-8000-000000000000'
export const OTHER = 'bbbb2222-0000-4000-8000-000000000000'
export const FOLDER = '/home/sam/.claude/waiting-for-you'
export const TOOL = 'mcp__waiting-for-you__card'

export type Options = {
  files?: Record<string, string>
  store?: Record<string, unknown>
  env?: Record<string, string>
  box?: string
  id?: string
  root?: string
  surfaces?: string[]
  /** Answers a command; null = the program is not installed. */
  program?: (argv: readonly string[]) => { exitCode: number; stdout: string } | null
  isPlaced?: boolean
  isCopied?: boolean
  /** An engine that gives files no version (it is allowed to). */
  isOld?: boolean
  /** Another conversation writes this under `key` just before our first write to it. */
  race?: { key: string; value: unknown }
}

/** Whether paths reach the pretend computer in the form Windows gives them. The engine rewrites a path before any hook hears it. */
export const system = { isWindows: false }

/** `/home/sam/a.md` -> `D:\\home\\sam\\a.md`, `C:/Users/sam/a.md` -> `C:\\Users\\sam\\a.md`. On Windows itself nothing is left to do. */
function asOnWindows(path: string): string {
  // Linux and macOS take a path with a drive for a relative one and put the working directory in front.
  const own = path.replace(/^.*(?=[A-Z]:[\\/])/, '')
  return (/^[A-Z]:/.test(own) ? own : `D:${own}`).replace(/\//g, '\\')
}

/** One spelling for all systems: no drive, forward slashes. */
const plainPath = (path: string) => path.replace(/\\/g, '/').replace(/^.*[A-Z]:(?=\/)/, '')

/** Resolves when the mod has nothing under way in the present test's world. */
let idle: () => Promise<void> = async () => undefined

export function world(engine: On, o: Options = {}) {
  const clock = mock.clock(engine, { now: NOW })
  // The clock's own `settle` takes a quiet event loop for "finished", which is wrong when an answer comes a moment late.
  // So every call the mod makes is counted, and the test goes on when none is open and no new one follows.
  let open = 0
  let made = 0
  const on = ((event: string, hook: (...args: unknown[]) => Promise<unknown>) =>
    engine(event as never, (async (...args: unknown[]) => {
      open += 1
      made += 1
      try {
        return await hook(...args)
      } finally {
        open -= 1
      }
    }) as never)) as unknown as On
  idle = async () => {
    for (let quiet = 0; quiet < 3; ) {
      const before = made
      await new Promise<void>(resolve => { setTimeout(resolve, 1) })
      await clock.settle()
      quiet = open === 0 && made === before ? quiet + 1 : 0
    }
  }
  mock.env(engine, o.env ?? { HOME: '/home/sam', LANG: 'en_US.UTF-8' })
  const files = new Map(Object.entries(o.files ?? {}).map(([path, text]) => [plainPath(path), { text, version: 1 }]))
  const store = new Map(Object.entries(o.store ?? {}).map(([key, value]) => [key, { value, version: 1 }]))
  const state = { box: o.box ?? '', id: o.id ?? ME }
  const seen = {
    toasts: [] as string[], copied: [] as string[], opened: [] as string[], ran: [] as string[][], tools: [] as { name: string; description: string }[], sent: [] as string[],
  }
  const value = (v: unknown) => ({ value: v }) as never
  const paths: string[] = []
  const heard = (path: string) => {
    const asked = system.isWindows ? asOnWindows(path) : path
    paths.push(asked)
    return plainPath(asked)
  }

  on('store.get', async ($, e) => {
    const held = store.get(e.key)
    return (e.isVersioned ? { value: held?.value, version: held?.version ?? 0 } : { value: held?.value }) as never
  })
  let race = o.race
  on('store.set', async ($, e) => {
    if (race?.key === e.key) {
      store.set(e.key, { value: race.value, version: 99 })
      race = undefined
    }
    const version = store.get(e.key)?.version ?? 0
    if (e.ifVersion !== undefined && e.ifVersion !== version) return value({ isSet: false, version })
    store.set(e.key, { value: JSON.parse(JSON.stringify(e.value)), version: version + 1 })
    return value(e.ifVersion === undefined ? undefined : { isSet: true, version: version + 1 })
  })
  on('fs.stat', async ($, e) => {
    const f = files.get(heard(e.path))
    if (!f) throw new Error('ENOENT')
    return value({ kind: 'file', size: f.text.length, mtimeMs: f.version, isLink: false, ...(o.isOld ? {} : { version: f.version }) })
  })
  on('fs.read', async ($, e) => value(files.get(heard(e.path))?.text ?? ''))
  on('fs.write', async ($, e) => {
    const version = files.get(heard(e.path))?.version ?? 0
    const { ifVersion, text } = e as { ifVersion?: number; text?: string }
    if (ifVersion !== undefined && ifVersion !== version) return value({ isSet: false, version })
    files.set(heard(e.path), { text: text ?? '', version: version + 1 })
    return value({ isSet: true, version: version + 1 })
  })
  on('fs.list', async ($, e) => {
    const names = [...files.keys()].filter(p => p.startsWith(`${heard(e.path)}/`)).map(p => p.slice(`${heard(e.path)}/`.length))
    if (names.length === 0) throw new Error('ENOENT')
    return value(names.map(name => ({ name, kind: 'file', size: 1, mtimeMs: 1 })))
  })
  on('process.run', async ($, e) => {
    seen.ran.push([...e.argv])
    const got = o.program?.(e.argv) ?? null
    if (got === null) throw new Error('ENOENT')
    return value({ stderr: '', isStdoutTruncated: false, isStderrTruncated: false, ...got })
  })
  on('session.id', async () => value(state.id))
  on('session.root', async () => value(o.root ?? '/home/sam/projects/bakery-site'))
  on('session.surfaces', async () => value(o.surfaces ?? ['desktop']))
  on('prompt.read', async () => value({ text: state.box, cursor: 0 }))
  on('prompt.fill', async ($, e) => {
    state.box = e.mode === 'append' ? state.box + e.text : e.text
    return { isFilled: true, text: state.box } as never
  })
  on('prompt.submit', async ($, e) => {
    seen.sent.push(e.text)
    return { text: e.text }
  })
  on('classic.UserPromptSubmit', async () => ({}) as never)
  on('turn.complete', async () => ({ text: '' }) as never)
  on('ui.toast', async ($, e) => {
    seen.toasts.push(e.text ?? '')
    return value(undefined)
  })
  on('ui.copy', async ($, e) => {
    seen.copied.push(e.text)
    return value(o.isCopied === false ? { isCopied: false, reason: 'no-clipboard' } : { isCopied: true })
  })
  on('ui.open', async ($, e) => {
    seen.opened.push(e.id)
    return value(o.isPlaced === false ? { isPlaced: false, reason: 'narrow' } : { isPlaced: true })
  })
  on('command.register', async ($, e) => value({ command: e.name }))
  on('tool.register', async ($, e) => {
    seen.tools.push({ name: e.name, description: e.description })
    return value({ tool: `mcp__waiting-for-you__${e.name}` })
  })
  on('ui.render', async () => ({ type: 'Box', props: {}, children: [] }) as never)
  on('session.start', async () => ({ cwd: '/' }) as never)
  return { clock, state, files, store, paths, ...seen }
}
export type World = ReturnType<typeof world>

export async function start($: Engine, w: World) {
  await $.session.start({ source: 'startup', cwd: '/', surface: 'desktop', isInteractive: true } as never)
  await idle()
}
export async function minutes(w: World, n: number) {
  for (let i = 0; i < n; i += 1) {
    await w.clock.advance(60_000)
    await idle()
  }
}

const SITES = {
  panel: { component: 'Pane', requestId: 'waiting-for-you', props: { title: 'x', isFocused: false, bodyColumns: 60, placement: 'dock', scroll: { offset: 0, bodyRows: 40 }, view: {} } },
  band: { component: 'AbovePrompt', props: { hasSurvey: false, isWorking: false, maxRows: 10, bodyColumns: 100 } },
}
export type Site = keyof typeof SITES
export const mount = ($: Engine, site: Site = 'panel', surface = 'desktop') => $.ui.mount({ plugin: 'waiting-for-you', surface, ...SITES[site] } as never)

/** Every word on the drawing, buttons included. */
export async function words($: Engine, site: Site = 'panel', surface = 'desktop'): Promise<string> {
  const ui = await mount($, site, surface)
  const out = [...(await ui.findAll({ type: 'Text' })), ...(await ui.findAll({ type: 'Button' }))].map(n => n.text).join('\n')
  await ui.unmount()
  return out
}
export async function keys($: Engine, site: Site = 'panel'): Promise<string[]> {
  const ui = await mount($, site)
  const out = (await ui.findAll({ type: 'Button' })).map(b => b.key ?? '')
  await ui.unmount()
  return out
}
export async function press($: Engine, start: string, site: Site = 'panel') {
  const key = (await keys($, site)).find(k => k.startsWith(start))
  if (key === undefined) throw new Error(`no button ${start}`)
  const ui = await mount($, site)
  await ui.press({ key })
  await idle()
  await ui.unmount()
}
export async function type($: Engine, start: string, text: string) {
  const ui = await mount($)
  const key = (await ui.findAll({ type: 'Input' })).map(i => i.key ?? '').find(k => k.startsWith(start))
  await ui.input({ key: key ?? start, text })
  await idle()
  await ui.unmount()
}

export const decision = (over: object = {}) => ({
  title: 'Should the bakery site show prices?',
  about: 'The new menu page is ready. It can list the cakes with or without prices.',
  why: 'The page cannot go live before this is settled.',
  options: [{ choice: 'Show prices', effect: 'Visitors see what a cake costs.' }, { choice: 'Hide prices', effect: 'Visitors have to call and ask.' }],
  recommend: { choice: 'Show prices', reason: 'Most visitors look for them first.' },
  ...over,
})
export const ask = (over: object = {}) => ({
  kind: 'decision', session: OTHER, sessionName: 'bakery-site: Menu page', folder: '/home/sam/projects/bakery-site', at: NOW - HOUR, isUrgent: false, ...decision(), ...over,
})
export const call = ($: Engine, input: object) => $.tool.call({ tool: TOOL, ...input } as never) as Promise<{ result?: unknown; deny?: string; text?: string; isError?: boolean }>
/** The person presses Enter on what is in the message box. */
export async function enter($: Engine, w: World, text = w.state.box, kind = 'composer') {
  w.state.box = ''
  await $.prompt.submit({ text, origin: { kind } } as never)
  await idle()
}
export async function reply($: Engine, w: World, answer: string, over: object = {}) {
  await $.turn.complete({ answer, durationMs: 1, isAborted: false, turnId: 't', reason: 'answer', ...over } as never)
  await idle()
}
