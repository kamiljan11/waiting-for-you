# Write a source

A source puts cards on the panel. There are two ways.

## 1. A file in the inbox (any language, no change to this mod)

Your program writes a JSON file into the folder `waiting-for-you/inbox` in your Claude folder (`~/.claude`, on Windows `C:\Users\<you>\.claude`). Within a minute the card is on the panel. When the matter is over, your program deletes the file and the card goes away.

```json
{
  "title": "The disk is almost full. Shall we make room?",
  "about": "Only 4% of the main disk is free.",
  "why": "When it is full, programs can no longer save your files.",
  "options": [
    { "choice": "Show me what is big", "effect": "Claude lists the biggest folders and deletes nothing." },
    { "choice": "Leave it", "effect": "The card comes back when the number changes." }
  ],
  "recommend": { "choice": "Show me what is big", "reason": "Looking costs nothing." },
  "from": "disk check",
  "urgent": false,
  "since": "2030-05-14T10:00:00Z",
  "link": "https://example.com/more"
}
```

- Only `title` is required. One file may hold a list of cards: `[{...}, {...}]`.
- The name has to end with `.json`. Write to another name first and rename it, so that nobody reads half a file.
- A card that was closed stays closed as long as its words are the same. New words are a new matter.
- At most 50 files of 256 KB are read. Longer texts are cut: 200 characters for the title, 800 for `about`, five options.
- A file that is not a valid card is named on the panel.
- The words of a card go into the message box when you answer it or ask Claude to explain it. Do not copy text from strangers, such as an e-mail, into a card.

[`examples/disk_space.py`](../examples/disk_space.py) is a complete program of about 60 lines. Let cron, launchd or the Windows Task Scheduler run it.

Write for a reader who knows nothing about the matter: a question in the title, no codes or file names, what each answer leads to. A good test is whether you could decide from the card alone.

## 2. A source inside the mod (TypeScript)

Do this when the source needs something only Claude Code can give, or should work for everybody.

1. Add `hooks/sources/<name>.ts` with one function:

   ```ts
   import type { EngineInterface } from 'claude-code'
   import type { Context, Reading } from './source'

   export async function readBirthdays($: EngineInterface, { texts, now }: Context): Promise<Reading> {
     return { cards: [], problems: [] }
   }
   ```

   `types/index.d.ts` describes every field of a card. `hooks/sources/inbox.ts` is a short example.

2. Add one line to `readAll` in `hooks/sources/index.ts`.
3. If "Done" should change something where the matter lives, as the lists do, add a line to `closeAt` too.
4. Put its words into `hooks/texts.ts`, in both languages, and its switch into `hooks/settings.ts`.
5. Add tests. `tests/world.ts` is the pretend computer they run on.

Rules that keep the panel honest:

- It runs once a minute in every open conversation. Keep it cheap, and keep slow results in `$.store` as `pull-requests.ts` does.
- "I could not look" is not "nothing waits". Return a sentence in `problems`, or throw: then the panel says that the source failed.
- Text by other people (a title on GitHub) may be shown, but must not go into the message box. Use `request` with your own words and an address.
- Pass `$` only to functions written as `function name($) { ... }`. Claude Code refuses to load the mod otherwise; `claude plugin validate .` tells you where.
