// What outlives a conversation: the decisions Claude left and what the person did with them. Every open conversation writes here,
// so a value is written only over the version it was read at.
import type { EngineInterface } from 'claude-code'

import type { Ask, Person } from '../types'
import { DAY, NOBODY } from './cards'

const TRIES = 5
const MAX_ASKS = 200
const KEEP_CLOSED_MS = 60 * DAY

type Key = 'asks' | 'person'

const plain = (v: unknown): Record<string, unknown> => (typeof v === 'object' && v !== null && !Array.isArray(v) ? (v as Record<string, unknown>) : {})

// Changes made in this conversation go one after another; the version guards against the other conversations.
let last: Promise<unknown> = Promise.resolve()

function change<T>($: EngineInterface, key: Key, read: (v: unknown) => T, fn: (v: T) => T): Promise<T> {
  const job = last.then(async () => {
    for (let i = 0; i < TRIES; i += 1) {
      const { value, version } = await $.store.get(key, { isVersioned: true })
      const next = fn(read(value))
      if (JSON.stringify(next) === JSON.stringify(value)) return next
      if ((await $.store.set(key, next, { ifVersion: version })).isSet) return next
    }
    throw new Error('store busy')
  })
  last = job.catch(() => undefined)
  return job
}

const personOf = (v: unknown): Person => ({ ...NOBODY, ...(plain(v) as Partial<Person>) })
const asksOf = (v: unknown) => plain(v) as Record<string, Ask>

export async function readPerson($: EngineInterface): Promise<Person> {
  return personOf(await $.store.get('person'))
}

export async function readAsks($: EngineInterface): Promise<Record<string, Ask>> {
  return asksOf(await $.store.get('asks'))
}

export async function changePerson($: EngineInterface, fn: (p: Person) => Person): Promise<Person> {
  const now = await $.clock.now()
  return change($, 'person', personOf, p => {
    const n = fn(p)
    return {
      ...n,
      later: Object.fromEntries(Object.entries(n.later).filter(([, until]) => until > now)),
      closed: Object.fromEntries(Object.entries(n.closed).filter(([, c]) => now - c.at < KEEP_CLOSED_MS)),
      answers: n.answers.filter(a => now - a.at < 14 * DAY),
    }
  })
}

export async function changeAsks($: EngineInterface, fn: (asks: Record<string, Ask>) => Record<string, Ask>): Promise<void> {
  await change($, 'asks', asksOf, asks => Object.fromEntries(Object.entries(fn(asks)).sort(([, a], [, b]) => b.at - a.at).slice(0, MAX_ASKS)))
}
