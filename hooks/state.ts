// Values the drawing reads; a write redraws whatever shows them. The engine wants the four references and their use in one file.
import { atom, read, update } from 'claude-code'
import type { EngineInterface } from 'claude-code'

import type { Person, Snapshot, View } from '../types'
import { NOBODY } from './cards'

export const PANE = 'waiting-for-you'
const FOLDED: View = { isAll: false, isHidden: false, open: [], hereKeys: [] }

const snapshot = atom({ plugin: 'waiting-for-you', key: 'snapshot' } as const, null, { shape: 'snapshot-1' })
const person = atom({ plugin: 'waiting-for-you', key: 'person' } as const, NOBODY, { shape: 'person-1' })
const view = atom({ plugin: 'waiting-for-you', key: 'view' } as const, FOLDED, { shape: 'view-1' })
const me = atom({ plugin: 'waiting-for-you', key: 'me' } as const, '')

const isSame = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b)

export async function getSnapshot($: EngineInterface): Promise<Snapshot | null> {
  return read($, snapshot)
}

export async function setSnapshot($: EngineInterface, next: Snapshot): Promise<void> {
  if (!isSame(await read($, snapshot), next)) await update($, snapshot, () => next)
}

export async function getPerson($: EngineInterface): Promise<Person> {
  return read($, person)
}

export async function setPerson($: EngineInterface, next: Person): Promise<void> {
  if (!isSame(await read($, person), next)) await update($, person, () => next)
}

export async function getView($: EngineInterface): Promise<View> {
  return read($, view)
}

export async function changeView($: EngineInterface, fn: (v: View) => View): Promise<void> {
  await update($, view, fn)
}

/** This conversation's id. */
export async function getMe($: EngineInterface): Promise<string> {
  return read($, me)
}

export async function setMe($: EngineInterface, id: string): Promise<void> {
  if ((await read($, me)) !== id) await update($, me, () => id)
}
