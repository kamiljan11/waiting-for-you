import type { EngineInterface } from 'claude-code'

const MAX_BYTES = 256 * 1024
// The text of an unchanged file is not read again.
const known = new Map<string, { version: string; text: string }>()

/** The text of a small file, null when there is none. A file that is there and cannot be read throws. */
export async function textOf($: EngineInterface, path: string): Promise<string | null> {
  let stat
  try {
    stat = await $.fs.stat(path)
  } catch {
    known.delete(path)
    return null
  }
  if (stat.size > MAX_BYTES) throw new Error('too large')
  const version = `${stat.size}:${stat.mtimeMs}`
  const held = known.get(path)
  if (held?.version === version) return held.text
  const text = await $.fs.read(path)
  // UTF-16, which old Windows programs write: read as UTF-8 it would look like a file with nothing in it.
  if (text.includes('\0')) throw new Error('not UTF-8')
  known.set(path, { version, text })
  return text
}
