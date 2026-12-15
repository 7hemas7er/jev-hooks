// The field report (scripts/field-report.ts), offline: on a log built here, next to the
// holdout measurement of the bench, and from the command line. No real log is read and
// the user layer is always a temporary directory.
import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import {
  benchRules, compare, impliedPrevalence, main, mondayOf, parseArgs, parseLog, quantiles, renderField, summarizeField,
} from '../../scripts/field-report.ts'
import { effectiveConfig, parseReport } from '../../scripts/simulate-policy.ts'
import { questionHash, wireQuestion } from '../../src/core/systemone.ts'

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..')
const HOLDOUT = join(ROOT, 'bench', 'results', '2026-09-26-holdout')
const AUTH_HOLDOUT_2 = join(ROOT, 'bench', 'results', '2026-11-27-holdout-auth-2')

let base = ''
let empty = ''

before(() => {
  base = mkdtempSync(join(tmpdir(), 'jev-hooks-field-'))
  empty = join(base, 'empty-user')
  mkdirSync(empty)
})

after(() => {
  if (base !== '') rmSync(base, { recursive: true, force: true })
})

interface Line {
  ts: string; id: string; repo?: string; lane?: string; items?: string[]; cached?: boolean
  omitted?: number; requests?: number; ms?: number; policy?: string; questions?: Record<string, string>
}

function review(o: Line): string {
  return JSON.stringify({
    ts: o.ts, origin: 'hook', session: 's1', repo: o.repo ?? 'private-repo-name', review_id: o.id, outcome: 'ok',
    lane: o.lane ?? 'MERGE', requests: o.requests ?? 2, ms: o.ms ?? 2000,
    files: { examined: 3, ignored: 0, omitted: o.omitted ?? 0 },
    values: { touches_auth: { raw: 0.1, cal: 0.1 } },
    escalation: o.items ?? [],
    sha: { policy: o.policy ?? 'aaaaaaaaaaaa', checks: 'bbbbbbbbbbbb', calibration: 'cccccccccccc', questions: o.questions ?? { touches_auth: 'h1' } },
    ...(o.cached ? { from_cache: true } : {}),
  })
}

const event = (ts: string, outcome: string, more: Record<string, unknown> = {}): string =>
  JSON.stringify({ ts, origin: 'hook', session: 's1', outcome, ...more })

const LOG = [
  review({ ts: '2026-11-17T10:00:00+01:00', id: 'r1' }),
  review({ ts: '2026-11-17T11:00:00+01:00', id: 'r2', lane: 'NITS', items: ['touches_auth', 'touches_auth', 'coverage'], omitted: 4, requests: 9, ms: 9000 }),
  review({ ts: '2026-11-17T11:01:00+01:00', id: 'r2b', lane: 'NITS', items: ['touches_auth', 'coverage'], omitted: 4, requests: 9, cached: true }),
  review({ ts: '2026-11-18T09:00:00+01:00', id: 'r3', lane: 'NITS', items: ['coverage'], omitted: 2, requests: 9, ms: 4500, repo: 'another-repo' }),
  review({ ts: '2026-11-24T09:00:00+01:00', id: 'r4' }),
  event('2026-11-17T10:00:05+01:00', 'commit_done', { review_id: 'r1', escalation: [] }),
  event('2026-11-18T09:00:05+01:00', 'commit_done', { review_id: 'r3', escalation: ['coverage'] }),
  event('2026-11-17T11:00:02+01:00', 'escalation_allowed', { review_id: 'r2', escalation: ['touches_auth'] }),
  event('2026-11-19T09:00:00+01:00', 'uncertain', { reason: 'the commit directory does not exist' }),
  event('2026-11-19T09:10:00+01:00', 'uncertain', { reason: 'the commit directory does not exist' }),
  '{"ts": "2026-11-19T10:00:00+01:00", "outcome": "ok", "lane": "MER',
  '[1, 2]',
  '',
].join('\n')

test('quantiles: nearest rank, null on an empty sample', () => {
  assert.equal(quantiles([]), null)
  assert.deepEqual(quantiles([5]), { p50: 5, p90: 5, max: 5 })
  assert.deepEqual(quantiles([10, 1, 2, 3, 4, 5, 6, 7, 8, 9]), { p50: 5, p90: 9, max: 10 })
})

test('mondayOf: the Monday of the week, across a month and a year', () => {
  assert.equal(mondayOf('2026-11-16'), '2026-11-16')
  assert.equal(mondayOf('2026-11-22'), '2026-11-16')
  assert.equal(mondayOf('2026-12-03'), '2026-11-30')
  assert.equal(mondayOf('2027-01-01'), '2026-12-28')
  assert.equal(mondayOf('not a date'), 'not a date')
})

test('impliedPrevalence: the share of real problems that explains a field rate', () => {
  // rates that are exact in binary, so the expected values are too
  assert.equal(impliedPrevalence(0.25, 0.75, 0.25), 0)
  assert.equal(impliedPrevalence(0.5, 0.75, 0.25), 0.5)
  assert.equal(impliedPrevalence(0.125, 0.75, 0.25), 0, 'below the false positive rate: no problem is needed')
  assert.ok((impliedPrevalence(0.875, 0.75, 0.25) ?? 0) > 1, 'above the true positive rate: the bench rates do not hold')
  assert.equal(impliedPrevalence(0.5, 0.25, 0.25), null, 'a rule that does not separate implies nothing')
})

test('parseLog: reviews, events, broken lines and --since', () => {
  const log = parseLog([LOG])
  assert.equal(log.reviews.length, 5)
  assert.equal(log.skipped, 2, 'the cut line and the line that is not an object')
  assert.deepEqual([...log.committed].sort(), ['r1', 'r3'])
  assert.equal(log.uncertain.get('the commit directory does not exist'), 2)
  assert.deepEqual(log.reviews[1].items, ['touches_auth', 'coverage'], 'an item repeated in one review counts once')
  assert.equal(log.reviews[2].cached, true)

  const later = parseLog([LOG], { since: '2026-11-18' })
  assert.deepEqual(later.reviews.map((r) => r.reviewId), ['r3', 'r4'])
  assert.equal(later.uncertain.get('the commit directory does not exist'), 2)
  assert.deepEqual([...later.committed], ['r3'])
})

test('parseLog: several files are read as one log, in time order', () => {
  const [first, ...rest] = LOG.split('\n')
  const log = parseLog([rest.join('\n'), first])
  assert.equal(log.reviews[0].reviewId, 'r1')
  assert.equal(log.reviews.length, 5)
})

test('summarizeField: rates on the fresh reviews, one block per configuration', () => {
  const f = summarizeField(parseLog([LOG]))
  assert.equal(f.configs.length, 1)
  const c = f.configs[0]
  assert.equal(c.config, 'aaaaaaaa/bbbbbbbb/cccccccc')
  assert.deepEqual([c.reviews, c.cached, c.fresh], [5, 1, 4])
  assert.equal(c.repos, 2)
  assert.equal(c.committed, 2)
  assert.deepEqual(c.lanes, { MERGE: 2, NITS: 2 })
  assert.equal(c.escalated, 2)
  assert.deepEqual(c.items, { coverage: 2, touches_auth: 1 }, 'the cached review does not count twice')
  assert.equal(c.onlyCoverage, 1)
  assert.equal(c.omitted.reviews, 2)
  assert.deepEqual(c.omitted.files, { p50: 2, p90: 4, max: 4 })
  assert.deepEqual(c.omitted.requests, { p50: 9, p90: 9, max: 9 })
  assert.deepEqual(c.msPerRequest, { p50: 1000, p90: 1000, max: 1000 })
  assert.deepEqual(f.weeks, [
    { monday: '2026-11-16', fresh: 3, escalated: 2, omitted: 2 },
    { monday: '2026-11-23', fresh: 1, escalated: 0, omitted: 0 },
  ])
  assert.deepEqual(f.uncertain, [{ reason: 'the commit directory does not exist', n: 2 }])
  assert.equal(f.outcomes.ok, 5)
})

test('summarizeField: a changed policy starts a new configuration', () => {
  const text = [
    review({ ts: '2026-11-17T10:00:00+01:00', id: 'a' }),
    review({ ts: '2026-11-20T10:00:00+01:00', id: 'b', policy: 'dddddddddddd', items: ['touches_auth'], questions: { touches_auth: 'h2' } }),
  ].join('\n')
  const f = summarizeField(parseLog([text]))
  assert.deepEqual(f.configs.map((c) => c.config), ['aaaaaaaa/bbbbbbbb/cccccccc', 'dddddddd/bbbbbbbb/cccccccc'])
  assert.deepEqual(f.configs.map((c) => c.fresh), [1, 1])
  assert.equal(f.configs[1].questions.touches_auth, 'h2')
})

test('an empty log gives an empty report, not an error', () => {
  const f = summarizeField(parseLog(['']))
  assert.equal(f.from, null)
  assert.match(renderField(f), /no review in the log/)
})

test('bench comparison: the escalation rules of the policy, and a changed question is not compared', () => {
  const b = benchRules(HOLDOUT, { configDir: empty })
  const checks = b.rules.map((r) => r.check)
  assert.deepEqual(checks, ['hardcoded_secret', 'injection_risk', 'weakens_tests', 'touches_auth'])
  const auth = b.rules.find((r) => r.check === 'touches_auth')
  assert.ok(auth && auth.tpr !== null && auth.fpr !== null && auth.tpr > auth.fpr)
  assert.match(auth.questionHash ?? '', /^[0-9a-f]{64}$/)

  // 50 fresh reviews, 10 escalated on touches_auth, asked with the measured question
  const lines: string[] = []
  for (let k = 0; k < 50; k++) {
    lines.push(review({
      ts: `2026-11-17T10:${String(k).padStart(2, '0')}:00+01:00`, id: `r${k}`,
      items: k < 10 ? ['touches_auth'] : [], questions: { touches_auth: auth.questionHash as string },
    }))
  }
  const same = compare(summarizeField(parseLog([lines.join('\n')])).configs[0], b.rules)
  const row = same.find((x) => x.check === 'touches_auth')
  assert.ok(row)
  assert.equal(row.comparable, 'ok')
  assert.deepEqual(row.field, { n: 10, of: 50, rate: 0.2 })
  assert.equal(row.impliedPrevalence, impliedPrevalence(0.2, auth.tpr as number, auth.fpr as number))
  assert.equal(same.find((x) => x.check === 'hardcoded_secret')?.comparable, 'question not in the log')

  const changed = compare(summarizeField(parseLog([LOG])).configs[0], b.rules)
  assert.equal(changed.find((x) => x.check === 'touches_auth')?.comparable, 'question changed')
})

test('bench comparison: a measurement that holds today\'s text under another variant\'s name is compared, with a note', () => {
  const b = benchRules(AUTH_HOLDOUT_2, { configDir: empty })
  const auth = b.rules.find((r) => r.check === 'touches_auth')
  assert.ok(auth)
  const today = questionHash(wireQuestion(effectiveConfig({ configDir: empty }).checks.defs.touches_auth))
  // as long as checks.json keeps the text adopted on 2026-11-27, measured there as "h_option"
  if (parseReport(readFileSync(join(AUTH_HOLDOUT_2, 'report.md'), 'utf8'), AUTH_HOLDOUT_2).variantHashes.touches_auth.h_option !== today) return
  assert.deepEqual(b.notes, ['touches_auth: read from variant "h_option", measured with today\'s checks.json text'])
  assert.deepEqual(b.warnings, [])
  assert.equal(auth.questionHash, today)
  assert.deepEqual([auth.tp, auth.positives, auth.fp, auth.negatives], [19, 22, 8, 42])

  const lines: string[] = []
  for (let k = 0; k < 50; k++) {
    lines.push(review({ ts: `2026-12-08T10:${String(k).padStart(2, '0')}:00+01:00`, id: `r${k}`, items: k < 10 ? ['touches_auth'] : [], questions: { touches_auth: today } }))
  }
  const f = summarizeField(parseLog([lines.join('\n')]))
  const rows = compare(f.configs[0], b.rules)
  const row = rows.find((x) => x.check === 'touches_auth')
  assert.equal(row?.comparable, 'ok')
  assert.equal(row?.impliedPrevalence, impliedPrevalence(0.2, 19 / 22, 8 / 42))
  const out = renderField(f, new Map([[f.configs[0].config, rows]]), { dir: 'bench/results/x', warnings: b.warnings, notes: b.notes })
  assert.match(out, /^note: touches_auth: read from variant "h_option", measured with today's checks\.json text$/m)
  assert.doesNotMatch(out, /question changed/)
})

test('the text never shows a repo name or a session id', () => {
  const log = parseLog([LOG])
  const f = summarizeField(log)
  const b = benchRules(HOLDOUT, { configDir: empty })
  const out = renderField(f, new Map(f.configs.map((c) => [c.config, compare(c, b.rules)])), { dir: 'bench/results/x', warnings: [] })
  assert.doesNotMatch(out, /private-repo-name|another-repo|s1\b/)
  assert.match(out, /repos 2/)
  assert.match(out, /escalated to Claude {6}2\/4 50\.0%/)
  assert.match(out, /not comparable: question changed/)
  assert.match(out, /commits the hook could not review \(2\)/)
  assert.match(out, /week of/)
})

test('command line: usage errors, help, text and JSON', () => {
  assert.throws(() => parseArgs([], '/x'), /missing the log/)
  assert.throws(() => parseArgs(['a', '--since', 'yesterday'], '/x'), /YYYY-MM-DD/)
  assert.throws(() => parseArgs(['a', '--config-dir', 'd'], '/x'), /only with --bench/)
  assert.throws(() => parseArgs(['a', '--nope'], '/x'), /unknown option/)
  assert.equal(parseArgs(['--help'], '/x'), 'help')

  const file = join(base, 'log.jsonl')
  writeFileSync(file, LOG)
  const run = (args: string[]): { code: number; out: string; err: string } => {
    let out = ''
    let err = ''
    const code = main(args, { HOME: base, XDG_CONFIG_HOME: join(base, 'no-config') }, (s) => { out += s }, (s) => { err += s })
    return { code, out, err }
  }
  assert.equal(run([join(base, 'missing.jsonl')]).code, 2)
  assert.match(run([join(base, 'missing.jsonl')]).err, /log not found/)

  const plain = run([file])
  assert.equal(plain.code, 0)
  assert.match(plain.out, /^field-report\n/)
  assert.doesNotMatch(plain.out, /bench tpr/)

  const withBench = run([file, '--bench', HOLDOUT, '--config-dir', empty])
  assert.equal(withBench.code, 0)
  assert.match(withBench.out, /bench: bench\/results\/2026-09-26-holdout/)
  assert.match(withBench.out, /bench tpr/)

  const json = JSON.parse(run([file, '--bench', HOLDOUT, '--config-dir', empty, '--json']).out)
  assert.equal(json.configs[0].fresh, 4)
  assert.equal(json.configs[0].bench.length, 4)
  assert.equal(json.skipped, 2)
  assert.doesNotMatch(JSON.stringify(json), /private-repo-name|another-repo/)

  assert.equal(run([file, '--bench', join(base, 'no-bench')]).code, 2)
})
