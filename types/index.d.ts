export type Option = { choice: string; effect: string }

/** now: marked as urgent; normal: a decision; low: a guess of ours (a question at the end of an answer) or your own open work. */
export type Urgency = 'now' | 'normal' | 'low'

/** One matter that waits for the person. This is what a source returns. */
export type Card = {
  /** Stable name of the matter. A new key is a new matter: it shows again even if the old one was closed. */
  key: string
  /** Name of the source that made the card. */
  source: string
  urgency: Urgency
  /** Small line above the title: a project, a file, a repository. */
  label: string
  title: string
  about: string
  why: string
  options: Option[]
  recommend: { choice: string; reason: string } | null
  /** When it started to wait, in ms; 0 when nobody knows. */
  since: number
  /** Id of the conversation that asks, '' when no conversation does. */
  session: string
  folder: string
  links: { label: string; href: string }[]
  /** A ready request for Claude, for a card that takes no answer. '' = the card takes an answer. */
  request: string
  /** False for a matter that closes by itself where it lives (a pull request). */
  canClose: boolean
}

/** What Claude (or our question finder) left for the panel; kept in the mod's store until it is settled. */
export type Ask = {
  kind: 'decision' | 'question'
  session: string
  sessionName: string
  folder: string
  at: number
  title: string
  about: string
  why: string
  options: Option[]
  recommend: { choice: string; reason: string } | null
  isUrgent: boolean
}

/** waiting: not in any message box yet; placed: in the box, Enter not pressed. A sent answer is deleted. */
export type Answer = { key: string; session: string; sessionName: string; title: string; text: string; at: number; state: 'waiting' | 'placed' }

/** What the person decided in the panel. All conversations share it. */
export type Person = {
  /** Card key -> hidden until (ms). */
  later: Record<string, number>
  /** isNoted: the matter is closed where it lives too (a ticked line). If it is open there again, it is a card again. */
  closed: Record<string, { at: number; title: string; source: string; isNoted?: boolean }>
  /** Keys that raise no line above the message box any more. */
  seen: string[]
  answers: Answer[]
  isBandOff: boolean
}

export type Snapshot = { cards: Card[]; problems: string[]; language: 'en' | 'pl'; firstCards: number }

export type View = { isAll: boolean; isHidden: boolean; open: string[]; hereKeys: string[] }

declare module 'claude-code' {
  interface PluginState {
    'waiting-for-you': {
      snapshot: Shaped<Snapshot | null>
      person: Shaped<Person>
      view: Shaped<View>
      /** This conversation's id. */
      me: string
    }
  }
}
