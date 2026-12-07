/**
 * Build the Dec 7 seed from the rev 1389993007 table fixture.
 * Writes the Pages data files and the app's public copy of the accepted file.
 */
import { readFile } from 'node:fs/promises'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { dataPaths, writeJson } from './lib/files.mjs'
import { parseBoostersFromHtml } from './lib/manifest.mjs'

const here = dirname(fileURLToPath(import.meta.url))
const root = resolve(here, '../..')
const html = await readFile(
  resolve(here, '../fixtures/rev-1389993007.tables.html'),
  'utf8',
)

const REV_ID = '1389993007'
const REV_AT = '2026-12-06T22:43:00Z'
const ACCEPTED_AT = '2026-12-07T00:00:00Z'

const parsed = parseBoostersFromHtml(html, {
  wikipediaRevId: REV_ID,
  wikipediaRevAt: REV_AT,
  acceptedAt: null,
})

const accepted = { ...parsed, acceptedAt: ACCEPTED_AT }
const paths = dataPaths(resolve(here, '../mission-control/data'))

await writeJson(paths.accepted, accepted)
await writeJson(paths.pending, parsed)
await writeJson(paths.diff, {
  fromRevId: REV_ID,
  toRevId: REV_ID,
  generatedAt: ACCEPTED_AT,
  changes: [],
  note: 'Dec 7 seed accepted from Wikipedia revision 1389993007. No open row changes.',
})
await writeJson(paths.state, {
  lastSeenRevId: REV_ID,
  lastSeenRevAt: REV_AT,
  updatedAt: ACCEPTED_AT,
  note: 'Dec 7 seed',
})
await writeJson(paths.log, [
  {
    acceptedAt: ACCEPTED_AT,
    wikipediaRevId: REV_ID,
    wikipediaRevAt: REV_AT,
    boosters: accepted.boosters.length,
    note: 'Initial seed accepted for the first deploy.',
  },
])
await writeJson(resolve(root, 'public/data/boosters-accepted.json'), accepted)

process.stdout.write(
  `Seeded ${accepted.boosters.length} boosters at revision ${REV_ID}\n`,
)
