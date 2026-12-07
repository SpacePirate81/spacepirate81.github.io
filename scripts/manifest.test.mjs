import { spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { existsSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { dataCommitNeeded, diffBoosters, parseBoostersFromHtml } from './lib/manifest.mjs'

const root = resolve(import.meta.dirname, '../..')
const html = readFileSync(
  resolve(import.meta.dirname, '../fixtures/rev-1389993007.tables.html'),
  'utf8',
)
const REV = {
  wikipediaRevId: '1389993007',
  wikipediaRevAt: '2026-12-06T22:43:00Z',
}

function hash(path) {
  return createHash('sha256').update(readFileSync(path)).digest('hex')
}

function tempDir() {
  return mkdtempSync(join(tmpdir(), 'booster-'))
}

function runScript(script, dir, env) {
  return spawnSync(process.execPath, [script], {
    cwd: dir,
    env: { ...process.env, ...env, BOOSTER_DATA_DIR: dir },
    encoding: 'utf8',
  })
}

describe('Falcon 9 booster parser', () => {
  const envelope = parseBoostersFromHtml(html, REV)

  it('produces 112 rows in first-flight order from rev 1389993007', () => {
    expect(envelope.boosters).toHaveLength(112)
    const orders = envelope.boosters.map((row) => row.orderFlown)
    expect(orders).toEqual(envelope.boosters.map((_row, index) => index + 1))
    expect(envelope.boosters[0].sn).toBe('B0001')
    expect(envelope.boosters[70].sn).toBe('B1067')
    expect(envelope.boosters.at(-1).sn).toBe('B1099')
    expect(envelope.boosters[69].first < envelope.boosters[70].first).toBe(true)
  })

  it('matches the fleet leaders and the short description style', () => {
    const bySn = new Map(envelope.boosters.map((row) => [row.sn, row]))
    expect(bySn.get('B1067')).toMatchObject({
      orderFlown: 71,
      flights: 37,
      status: 'Active',
      description: '37 flights, last Starlink 10-49, Aug 25, ASOG',
      first: '2021-06-03',
      last: '2026-08-25',
    })
    expect(bySn.get('B1063')).toMatchObject({ orderFlown: 70, flights: 36 })
    expect(bySn.get('B1071')).toMatchObject({ flights: 35, status: 'Active' })
    expect(bySn.get('B1062').description).toBe(
      'lost on landing, Starlink 8-6, Aug 2024',
    )
    expect(bySn.get('B1069').description).toBe('expended on MRV-1, Jul 2026')
    expect(bySn.get('B1028').description).toBe(
      'destroyed before flight, AMOS-6, Sep 2016',
    )
    expect(bySn.get('B0001').description).toBe('test article, manufactured in 2007')
    expect(bySn.get('B1022').description).toBe('retired after JCSAT-14, May 2016')
  })

  it('keeps the Dec 7 open conflicts and leaves every other row unflagged', () => {
    const flagged = envelope.boosters.filter((row) => row.flag)
    expect(flagged.map((row) => row.sn).sort()).toEqual(['B1086', 'B1091', 'B1095'])
    for (const row of flagged) {
      expect(row.flag.startsWith('CONFLICT — OPEN')).toBe(true)
    }
  })

  it('has no Prior field and no secrets', () => {
    for (const row of envelope.boosters) {
      expect(row).not.toHaveProperty('prior')
      expect(JSON.stringify(row)).not.toMatch(/ghp_|github_pat_|Bearer /)
    }
    expect(envelope.license).toBe('CC BY-SA 4.0')
    expect(envelope.sourceUrl).toContain('en.wikipedia.org/wiki/List_of_Falcon_9_first-stage_boosters')
  })
})

describe('hourly and accept scripts', () => {
  const hourly = resolve(import.meta.dirname, 'hourly.mjs')
  const accept = resolve(import.meta.dirname, 'accept.mjs')
  const parsed = parseBoostersFromHtml(html, REV)
  const accepted = { ...parsed, acceptedAt: '2026-12-07T00:00:00Z' }

  function writeSeed(dir, fileName, value) {
    writeFileSync(join(dir, fileName), `${JSON.stringify(value, null, 2)}\n`)
  }

  it('exits 0 and writes nothing when the revision id is unchanged', () => {
    const fixture = join(tmpdir(), `rev-same-${process.pid}.json`)
    writeFileSync(
      fixture,
      JSON.stringify({
        revision: { id: '1389993007', timestamp: REV.wikipediaRevAt },
        html: 'NOT-HTML',
      }),
    )
    const dir = tempDir()
    writeSeed(dir, 'boosters-accepted.json', accepted)
    writeSeed(dir, 'boosters-state.json', { lastSeenRevId: '1389993007' })
    const before = hash(join(dir, 'boosters-accepted.json'))
    const stateBefore = hash(join(dir, 'boosters-state.json'))
    const ran = runScript(hourly, dir, { BOOSTER_OFFLINE_FIXTURE: fixture })
    expect(ran.status).toBe(0)
    expect(JSON.parse(ran.stdout).action).toBe('unchanged')
    expect(dataCommitNeeded(JSON.parse(ran.stdout))).toBe(false)
    expect(hash(join(dir, 'boosters-accepted.json'))).toBe(before)
    expect(hash(join(dir, 'boosters-state.json'))).toBe(stateBefore)
    expect(existsSync(join(dir, 'boosters-pending.json'))).toBe(false)
  })

  it('writes pending only when a row changes and leaves accepted untouched', () => {
    const fixture = join(tmpdir(), `rev-new-${process.pid}.json`)
    writeFileSync(
      fixture,
      JSON.stringify({
        revision: { id: '1390000001', timestamp: '2026-12-07T18:00:00Z' },
        html,
      }),
    )
    const dir = tempDir()
    const stale = structuredClone(accepted)
    const leader = stale.boosters.find((row) => row.sn === 'B1067')
    leader.flights = 36
    leader.description = 'stale description'
    writeSeed(dir, 'boosters-accepted.json', stale)
    writeSeed(dir, 'boosters-state.json', {
      lastSeenRevId: '1389993007',
      lastSeenRevAt: REV.wikipediaRevAt,
    })
    const acceptedHash = hash(join(dir, 'boosters-accepted.json'))
    const ran = runScript(hourly, dir, {
      BOOSTER_OFFLINE_FIXTURE: fixture,
      BOOSTER_NOW: '2026-12-07T18:05:00Z',
    })
    expect(ran.status).toBe(0)
    const summary = JSON.parse(ran.stdout)
    expect(summary.action).toBe('pending')
    expect(summary.wrote).toEqual(['pending', 'diff', 'state'])
    expect(summary.wrote).not.toContain('accepted')
    expect(hash(join(dir, 'boosters-accepted.json'))).toBe(acceptedHash)
    const pending = JSON.parse(readFileSync(join(dir, 'boosters-pending.json'), 'utf8'))
    expect(pending.acceptedAt).toBeNull()
    expect(pending.boosters.find((row) => row.sn === 'B1067').flights).toBe(37)
    const diff = JSON.parse(readFileSync(join(dir, 'boosters-pending.diff.json'), 'utf8'))
    expect(diff.changes.some((change) => change.sn === 'B1067' && change.kind === 'changed')).toBe(
      true,
    )
  })

  it('records a new revision and skips pending when booster rows are unchanged', () => {
    const fixture = join(tmpdir(), `rev-quiet-${process.pid}.json`)
    writeFileSync(
      fixture,
      JSON.stringify({
        revision: { id: '1390000099', timestamp: '2026-12-07T19:00:00Z' },
        html,
      }),
    )
    const dir = tempDir()
    writeSeed(dir, 'boosters-accepted.json', accepted)
    writeSeed(dir, 'boosters-state.json', { lastSeenRevId: '1389993007' })
    const acceptedHash = hash(join(dir, 'boosters-accepted.json'))
    const ran = runScript(hourly, dir, {
      BOOSTER_OFFLINE_FIXTURE: fixture,
      BOOSTER_NOW: '2026-12-07T19:01:00Z',
    })
    expect(ran.status).toBe(0)
    expect(JSON.parse(ran.stdout)).toMatchObject({ action: 'rev-only', wrote: ['state'] })
    expect(hash(join(dir, 'boosters-accepted.json'))).toBe(acceptedHash)
    expect(existsSync(join(dir, 'boosters-pending.json'))).toBe(false)
    const state = JSON.parse(readFileSync(join(dir, 'boosters-state.json'), 'utf8'))
    expect(state.lastSeenRevId).toBe('1390000099')
  })

  it('accept copies pending onto accepted and stamps acceptedAt', () => {
    const dir = tempDir()
    const pending = {
      ...parsed,
      acceptedAt: null,
      boosters: parsed.boosters.map((row) =>
        row.sn === 'B1067' ? { ...row, description: 'pending only until accepted' } : row,
      ),
    }
    writeSeed(dir, 'boosters-pending.json', pending)
    writeSeed(dir, 'boosters-accepted.json', accepted)
    const pendingHash = hash(join(dir, 'boosters-pending.json'))
    const ran = runScript(accept, dir, { BOOSTER_NOW: '2026-12-07T18:04:00Z' })
    expect(ran.status).toBe(0)
    const next = JSON.parse(readFileSync(join(dir, 'boosters-accepted.json'), 'utf8'))
    expect(next.acceptedAt).toBe('2026-12-07T18:04:00Z')
    expect(next.boosters.find((row) => row.sn === 'B1067').description).toBe(
      'pending only until accepted',
    )
    expect(hash(join(dir, 'boosters-pending.json'))).toBe(pendingHash)
    const log = JSON.parse(readFileSync(join(dir, 'boosters-accept-log.json'), 'utf8'))
    expect(log).toEqual([
      {
        acceptedAt: '2026-12-07T18:04:00Z',
        wikipediaRevId: '1389993007',
        wikipediaRevAt: '2026-12-06T22:43:00Z',
        boosters: 112,
      },
    ])
  })

  it('diffs row fields and ignores an unchanged fleet', () => {
    expect(diffBoosters(parsed.boosters, parsed.boosters)).toEqual([])
    const changed = structuredClone(parsed.boosters)
    changed.find((row) => row.sn === 'B1069').flights = 33
    const diff = diffBoosters(parsed.boosters, changed)
    expect(diff).toHaveLength(1)
    expect(diff[0]).toMatchObject({
      sn: 'B1069',
      kind: 'changed',
      fields: { flights: { from: 32, to: 33 } },
    })
  })
})

describe('workflow file', () => {
  const yml = readFileSync(
    resolve(import.meta.dirname, '../.github/workflows/booster-manifest.yml'),
    'utf8',
  )

  it('is an hourly job plus an accept dispatch, with no secrets', () => {
    expect(yml).toContain("cron: '17 * * * *'")
    expect(yml).toContain('workflow_dispatch')
    expect(yml).toContain('node scripts/hourly.mjs')
    expect(yml).toContain('node scripts/accept.mjs')
    expect(yml).toContain('git diff --cached --quiet')
    expect(yml).not.toMatch(/ghp_|github_pat_|AKIA|secrets\./)
    expect(yml).not.toMatch(/raw\.githubusercontent\.com/)
  })
})
