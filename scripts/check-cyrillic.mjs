/**
 * Fail if Cyrillic appears outside the allowed Russian locale file.
 * Usage: node scripts/check-cyrillic.mjs
 */
import { readdir, readFile, stat } from 'node:fs/promises'
import { join, relative } from 'node:path'

const ROOT = process.cwd()
const ALLOWED = new Set(['src/i18n/locales/ru.json'])
const SKIP_DIRS = new Set([
  'node_modules',
  '.git',
  'dist',
  '.husky',
  'agent-transcripts',
])
const SKIP_FILES = new Set(['pnpm-lock.yaml'])
const BINARY_RE =
  /\.(png|jpe?g|gif|webp|ico|woff2?|ttf|eot|pdf|zip|map|svg)$/i
/** Cyrillic block U+0400–U+04FF (no literal Cyrillic in this file). */
const CYRILLIC_RE = /[\u0400-\u04FF]/

async function walk(dir, out = []) {
  for (const name of await readdir(dir)) {
    if (SKIP_DIRS.has(name)) continue
    const path = join(dir, name)
    const info = await stat(path)
    if (info.isDirectory()) await walk(path, out)
    else out.push(path)
  }
  return out
}

const hits = []
for (const file of await walk(ROOT)) {
  const rel = relative(ROOT, file).replaceAll('\\', '/')
  if (ALLOWED.has(rel) || SKIP_FILES.has(rel) || BINARY_RE.test(rel)) continue
  let text
  try {
    text = await readFile(file, 'utf8')
  } catch {
    continue
  }
  if (!CYRILLIC_RE.test(text)) continue
  text.split(/\r?\n/).forEach((line, i) => {
    if (CYRILLIC_RE.test(line)) {
      hits.push(`${rel}:${i + 1}: ${line.trim().slice(0, 120)}`)
    }
  })
}

if (hits.length) {
  console.error(
    `Cyrillic found outside ${[...ALLOWED].join(', ')}:\n${hits.join('\n')}`,
  )
  process.exit(1)
}

console.log('check:cyrillic OK')
