// Field report: what the reviewer did on real commits, read from the plugin's log
// (log.jsonl in the plugin data dir), next to what the bench says the same rules do.
//
// Why it is built this way:
// - the log holds only numbers, ids and hashes (no diff, no path): so does this report.
//   Repo names and session ids are in the log, and here they are only counted;
// - rates are comparable only under the same configuration: the reviews are grouped by
//   the policy, checks and calibration hashes each line records (a "configuration");
// - a review served from the cache is the same diff seen again: rates count the fresh
//   ones, so a commit retried five times does not weigh five times;
// - the field has no labels, so a rate alone does not say "false alarms". With --bench
//   the report puts the bench's TPR and FPR of each escalation rule next to the field
//   rate, and the share of commits that would have to really have the problem for the
//   three numbers to agree. An implausible share is where bench and field diverge;
// - no network, no key, no writes: only reads.
//
// Usage:
//   node scripts/field-report.ts LOG [LOG…] [--bench DIR] [--config-dir DIR]
//     [--since YYYY-MM-DD] [--json]
// Docs: bench/MEASUREMENT.md.
import { existsSync, readFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { formatNumber } from '../src/core/numbers.ts'
import { InputError } from './measure-questions.ts'
import { effectiveConfig, simulate, summarize, variantNote } from './simulate-policy.ts'

export const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..')

const EXIT_OK = 0
const EXIT_USAGE = 2

// ─── The log ──────────────────────────────────────────────────────────────────

export interface Review {
  ts: string
  origin: string
  repo?: string
  session?: string
  reviewId?: string
  cached: boolean
  lane: string
  requests: number
  ms: number
  omitted: number
  items: string[]                         // distinct escalation items: a check id or a reason
  config: string                          // policy, checks and calibration hashes, shortened
  questions: Record<string, string>       // check → sha256 of the question as sent
}

export interface FieldLog {
  reviews: Review[]
  committed: Set<string>                  // review ids followed by the commit
  uncertain: Map<string, number>          // why the hook could not tell which commit
  outcomes: Map<string, number>
  skipped: number                         // lines that are not JSON objects with a ts
}

const isObject = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null && !Array.isArray(x)
const text = (x: unknown): string | undefined => (typeof x === 'string' && x !== '' ? x : undefined)
const count = (x: unknown): number => (typeof x === 'number' && Number.isFinite(x) && x >= 0 ? x : 0)
const short = (x: unknown): string => (typeof x === 'string' ? x.slice(0, 8) : '—')
const bump = (m: Map<string, number>, k: string): void => void m.set(k, (m.get(k) ?? 0) + 1)

// A review line is one with a lane and the values: the others are events of the hook
// (uncertain, escalation_allowed, commit_done) or a review that ended in an error.
function reviewOf(x: Record<string, unknown>, ts: string): Review | undefined {
  const lane = text(x.lane)
  if (lane === undefined || !isObject(x.values)) return undefined
  const sha = isObject(x.sha) ? x.sha : {}
  const files = isObject(x.files) ? x.files : {}
  const questions: Record<string, string> = {}
  if (isObject(sha.questions)) for (const [k, h] of Object.entries(sha.questions)) if (typeof h === 'string') questions[k] = h
  const r: Review = {
    ts,
    origin: text(x.origin) ?? '—',
    cached: x.from_cache === true,
    lane,
    requests: count(x.requests),
    ms: count(x.ms),
    omitted: count(files.omitted),
    items: Array.isArray(x.escalation) ? [...new Set(x.escalation.filter((v): v is string => typeof v === 'string'))] : [],
    config: `${short(sha.policy)}/${short(sha.checks)}/${short(sha.calibration)}`,
    questions,
  }
  const repo = text(x.repo)
  const session = text(x.session)
  const reviewId = text(x.review_id)
  if (repo !== undefined) r.repo = repo
  if (session !== undefined) r.session = session
  if (reviewId !== undefined) r.reviewId = reviewId
  return r
}

// A log is appended to while it is read and rotated when it is full: a broken line is
// counted and skipped, never an error. since: a local date, compared with the start of ts.
export function parseLog(texts: readonly string[], o: { since?: string } = {}): FieldLog {
  const out: FieldLog = { reviews: [], committed: new Set(), uncertain: new Map(), outcomes: new Map(), skipped: 0 }
  for (const body of texts) {
    for (const line of body.split('\n')) {
      if (line.trim() === '') continue
      let x: unknown
      try {
        x = JSON.parse(line)
      } catch {
        out.skipped++
        continue
      }
      const ts = isObject(x) ? text(x.ts) : undefined
      if (!isObject(x) || ts === undefined) {
        out.skipped++
        continue
      }
      if (o.since !== undefined && ts.slice(0, 10) < o.since) continue
      const outcome = text(x.outcome) ?? '—'
      bump(out.outcomes, outcome)
      const r = reviewOf(x, ts)
      if (r) out.reviews.push(r)
      else if (outcome === 'uncertain') bump(out.uncertain, text(x.reason) ?? '—')
      else if (outcome === 'commit_done' && typeof x.review_id === 'string') out.committed.add(x.review_id)
    }
  }
  out.reviews.sort((a, b) => (a.ts < b.ts ? -1 : a.ts > b.ts ? 1 : 0))
  return out
}

// ─── Counts ───────────────────────────────────────────────────────────────────

export interface Quantiles { p50: number; p90: number; max: number }

// Nearest-rank quantiles: with few reviews an interpolated value would look more
// precise than it is.
export function quantiles(xs: readonly number[]): Quantiles | null {
  if (xs.length === 0) return null
  const s = [...xs].sort((a, b) => a - b)
  const at = (q: number): number => s[Math.min(s.length - 1, Math.max(0, Math.ceil(q * s.length) - 1))]
  return { p50: at(0.5), p90: at(0.9), max: s[s.length - 1] }
}

export interface ConfigSummary {
  config: string
  from: string
  to: string
  reviews: number
  cached: number
  fresh: number
  repos: number
  sessions: number
  committed: number                       // fresh reviews followed by the commit
  lanes: Record<string, number>
  escalated: number
  items: Record<string, number>           // fresh reviews with that item
  onlyCoverage: number                    // escalated for partial coverage and nothing else
  omitted: { reviews: number; files: Quantiles | null; requests: Quantiles | null }
  ms: Quantiles | null
  msPerRequest: Quantiles | null
  questions: Record<string, string>       // of the last review: the ones a bench must match
}

export interface Week { monday: string; fresh: number; escalated: number; omitted: number }

export interface FieldSummary {
  from: string | null
  to: string | null
  outcomes: Record<string, number>
  skipped: number
  configs: ConfigSummary[]
  weeks: Week[]
  uncertain: { reason: string; n: number }[]
}

const sortedRecord = (m: Map<string, number>): Record<string, number> =>
  Object.fromEntries([...m].sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1)))

// The Monday of the week of a local date: the weekday is that of the calendar date,
// whatever the offset in ts, so it is computed in UTC on the date alone.
export function mondayOf(date: string): string {
  const d = new Date(`${date}T00:00:00Z`)
  if (Number.isNaN(d.getTime())) return date
  d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7))
  return d.toISOString().slice(0, 10)
}

function summarizeConfig(config: string, all: readonly Review[], committed: ReadonlySet<string>): ConfigSummary {
  const fresh = all.filter((r) => !r.cached)
  const lanes = new Map<string, number>()
  const items = new Map<string, number>()
  for (const r of fresh) {
    bump(lanes, r.lane)
    for (const v of r.items) bump(items, v)
  }
  const omitted = fresh.filter((r) => r.omitted > 0)
  const timed = fresh.filter((r) => r.requests > 0)
  return {
    config,
    from: all[0].ts,
    to: all[all.length - 1].ts,
    reviews: all.length,
    cached: all.length - fresh.length,
    fresh: fresh.length,
    repos: new Set(all.map((r) => r.repo).filter((x) => x !== undefined)).size,
    sessions: new Set(all.map((r) => r.session).filter((x) => x !== undefined)).size,
    committed: fresh.filter((r) => r.reviewId !== undefined && committed.has(r.reviewId)).length,
    lanes: sortedRecord(lanes),
    escalated: fresh.filter((r) => r.items.length > 0).length,
    items: sortedRecord(items),
    onlyCoverage: fresh.filter((r) => r.items.length === 1 && r.items[0] === 'coverage').length,
    omitted: { reviews: omitted.length, files: quantiles(omitted.map((r) => r.omitted)), requests: quantiles(omitted.map((r) => r.requests)) },
    ms: quantiles(timed.map((r) => r.ms)),
    msPerRequest: quantiles(timed.map((r) => r.ms / r.requests)),
    questions: all[all.length - 1].questions,
  }
}

export function summarizeField(log: FieldLog): FieldSummary {
  const byConfig = new Map<string, Review[]>()
  for (const r of log.reviews) byConfig.set(r.config, [...(byConfig.get(r.config) ?? []), r])
  const weeks = new Map<string, Week>()
  for (const r of log.reviews) {
    if (r.cached) continue
    const monday = mondayOf(r.ts.slice(0, 10))
    const w = weeks.get(monday) ?? { monday, fresh: 0, escalated: 0, omitted: 0 }
    w.fresh++
    if (r.items.length > 0) w.escalated++
    if (r.omitted > 0) w.omitted++
    weeks.set(monday, w)
  }
  const n = log.reviews.length
  return {
    from: n > 0 ? log.reviews[0].ts : null,
    to: n > 0 ? log.reviews[n - 1].ts : null,
    outcomes: sortedRecord(log.outcomes),
    skipped: log.skipped,
    // in the order they first appear: the last one is the configuration in use
    configs: [...byConfig].map(([config, rs]) => summarizeConfig(config, rs, log.committed)),
    weeks: [...weeks.values()].sort((a, b) => (a.monday < b.monday ? -1 : 1)),
    uncertain: Object.entries(sortedRecord(log.uncertain)).map(([reason, k]) => ({ reason, n: k })),
  }
}

// ─── Bench comparison ─────────────────────────────────────────────────────────

export interface BenchRule {
  check: string
  text: string
  tpr: number | null
  fpr: number | null
  tp: number
  positives: number
  fp: number
  negatives: number
  questionHash?: string                   // of the measured question, when the report has it
}

export interface Comparison {
  check: string
  rule: string
  field: { n: number; of: number; rate: number | null }
  tpr: number | null
  fpr: number | null
  impliedPrevalence: number | null
  // 'ok', or why the bench numbers do not describe this configuration
  comparable: 'ok' | 'question changed' | 'question not in the log'
}

// The share π of commits that really have the problem, if the bench's rates held in
// the field: rate = π·tpr + (1 − π)·fpr. Below fpr it is 0, above tpr it is more than
// every commit (reported as it comes: a value above 1 says the bench rates do not hold).
export function impliedPrevalence(rate: number, tpr: number, fpr: number): number | null {
  if (!(tpr > fpr)) return null
  return Math.max(0, (rate - fpr) / (tpr - fpr))
}

// The escalation rules of the effective policy, with TPR and FPR replayed on a bench
// measurement. Only rules that escalate: the others never show up as a log item.
export function benchRules(dir: string, o: { configDir?: string; env?: NodeJS.ProcessEnv } = {}): { rules: BenchRule[]; warnings: string[]; notes: string[] } {
  const c = effectiveConfig(o)
  const s = simulate({ dir, config: c })
  const sum = summarize(s, c.policy.lanes.map((x) => x.name))
  const rules: BenchRule[] = []
  s.rules.forEach((x, k) => {
    if (x.rule.action !== 'escalation') return
    const r = sum.rules[k]
    const rule: BenchRule = {
      check: x.rule.check,
      text: x.text,
      tpr: r.positives > 0 ? r.tp / r.positives : null,
      fpr: r.negatives > 0 ? r.fp / r.negatives : null,
      tp: r.tp, positives: r.positives, fp: r.fp, negatives: r.negatives,
    }
    const h = s.measurement.questionHashes[x.rule.check]
    if (h !== undefined) rule.questionHash = h
    rules.push(rule)
  })
  return { rules, warnings: s.warnings, notes: Object.entries(s.variants).map(([id, name]) => variantNote(id, name)) }
}

export function compare(c: ConfigSummary, rules: readonly BenchRule[]): Comparison[] {
  return rules.map((b) => {
    const n = c.items[b.check] ?? 0
    const rate = c.fresh > 0 ? n / c.fresh : null
    const logged = c.questions[b.check]
    const comparable: Comparison['comparable'] = logged === undefined
      ? 'question not in the log'
      : b.questionHash !== undefined && b.questionHash !== logged ? 'question changed' : 'ok'
    return {
      check: b.check,
      rule: b.text,
      field: { n, of: c.fresh, rate },
      tpr: b.tpr,
      fpr: b.fpr,
      impliedPrevalence: rate !== null && b.tpr !== null && b.fpr !== null ? impliedPrevalence(rate, b.tpr, b.fpr) : null,
      comparable,
    }
  })
}

// ─── Text ─────────────────────────────────────────────────────────────────────

const pad = (x: string, n: number): string => (x.length >= n ? x : x + ' '.repeat(n - x.length))
const pct = (n: number, of: number): string => (of === 0 ? '—' : `${formatNumber((100 * n) / of, 1)}%`)
const share = (n: number, of: number): string => `${n}/${of} ${pct(n, of)}`
const num = (x: number | null, digits: number): string => (x === null ? '—' : formatNumber(x, digits))
const q = (x: Quantiles | null, digits = 0): string =>
  (x === null ? '—' : `p50 ${formatNumber(x.p50, digits)} · p90 ${formatNumber(x.p90, digits)} · max ${formatNumber(x.max, digits)}`)

export function renderField(f: FieldSummary, comparisons: ReadonlyMap<string, Comparison[]> = new Map(), bench?: { dir: string; warnings: string[]; notes?: string[] }): string {
  const lines: string[] = ['field-report']
  if (f.from === null) {
    lines.push('no review in the log')
    return `${lines.join('\n')}\n`
  }
  lines.push(`reviews from ${f.from} to ${f.to}`)
  lines.push(`log lines: ${Object.entries(f.outcomes).map(([k, n]) => `${k} ${n}`).join(' · ')}${f.skipped > 0 ? ` · unreadable ${f.skipped}` : ''}`)
  if (bench) {
    lines.push(`bench: ${bench.dir}`)
    for (const w of bench.warnings) lines.push(`warning: ${w}`)
    for (const n of bench.notes ?? []) lines.push(`note: ${n}`)
  }
  for (const c of f.configs) {
    lines.push('', `configuration ${c.config} (policy/checks/calibration) · ${c.from.slice(0, 10)} → ${c.to.slice(0, 10)}`)
    lines.push(`  reviews ${c.reviews} · from the cache ${c.cached} · fresh ${c.fresh} · repos ${c.repos} · sessions ${c.sessions}`)
    lines.push('  the rates below are on the fresh reviews')
    lines.push(`  followed by the commit   ${share(c.committed, c.fresh)}`)
    lines.push(`  lanes                    ${Object.entries(c.lanes).map(([k, n]) => `${k} ${share(n, c.fresh)}`).join(' · ')}`)
    lines.push(`  escalated to Claude      ${share(c.escalated, c.fresh)}`)
    const w = Math.max(...Object.keys(c.items).map((k) => k.length), 8) + 2
    for (const [k, n] of Object.entries(c.items)) lines.push(`    ${pad(k, w)}${share(n, c.fresh)}`)
    lines.push(`  only for coverage        ${share(c.onlyCoverage, c.fresh)}`)
    lines.push(`  with omitted files       ${share(c.omitted.reviews, c.fresh)}`)
    if (c.omitted.reviews > 0) {
      lines.push(`    files omitted          ${q(c.omitted.files)}`)
      lines.push(`    requests sent          ${q(c.omitted.requests)}`)
    }
    lines.push(`  time per review (ms)     ${q(c.ms)}`)
    lines.push(`  time per request (ms)    ${q(c.msPerRequest)}`)
    const cmp = comparisons.get(c.config)
    if (cmp && cmp.length > 0) {
      const wr = Math.max(...cmp.map((x) => x.rule.length), 4) + 2
      lines.push('', `  ${pad('rule', wr)}${pad('field', 20)}${pad('bench tpr', 11)}${pad('bench fpr', 11)}implied share of real problems`)
      for (const x of cmp) {
        const implied = x.comparable !== 'ok' ? `not comparable: ${x.comparable}` : x.impliedPrevalence === null ? '—' : pct(x.impliedPrevalence, 1)
        lines.push(`  ${pad(x.rule, wr)}${pad(share(x.field.n, x.field.of), 20)}${pad(num(x.tpr, 3), 11)}${pad(num(x.fpr, 3), 11)}${implied}`)
      }
    }
  }
  if (f.weeks.length > 1) {
    lines.push('', `${pad('week of', 12)}${pad('fresh', 8)}${pad('escalated', 18)}with omitted files`)
    for (const w of f.weeks) lines.push(`${pad(w.monday, 12)}${pad(String(w.fresh), 8)}${pad(share(w.escalated, w.fresh), 18)}${share(w.omitted, w.fresh)}`)
  }
  if (f.uncertain.length > 0) {
    lines.push('', `commits the hook could not review (${f.uncertain.reduce((a, x) => a + x.n, 0)}):`)
    for (const u of f.uncertain) lines.push(`  ${String(u.n).padStart(4)}  ${u.reason}`)
  }
  return `${lines.join('\n')}\n`
}

// ─── Command line ─────────────────────────────────────────────────────────────

const HELP = `Usage: node scripts/field-report.ts LOG [LOG…] [options]

  LOG                 a log of the plugin: log.jsonl (and log.1.jsonl) in the plugin data dir
  --bench DIR         a bench measurement (bench/results/<date>[-name]): adds, per escalation
                      rule, the bench TPR and FPR and the share of commits that would need to
                      really have the problem for the field rate to follow from them
  --config-dir DIR    with --bench: policy.json, checks.json and calibration.json from DIR
                      instead of the user layer
  --since YYYY-MM-DD  only the log lines from that local date on
  --json              the summary as JSON

Counts what the reviewer did on real commits, per configuration (the policy, checks and
calibration hashes in the log): lanes, escalations per item, partial coverage, times, and
why the hook could not review some commits. Prints only counts: no repo name, no session
id. No network, no writes. Docs: bench/MEASUREMENT.md.`

export interface FieldOptions { logs: string[]; bench?: string; configDir?: string; since?: string; json: boolean }

export function parseArgs(argv: readonly string[], cwd: string): FieldOptions | 'help' {
  const o: FieldOptions = { logs: [], json: false }
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i]
    if (a === '--help' || a === '-h') return 'help'
    if (a === '--json') {
      o.json = true
      continue
    }
    if (a === '--bench' || a === '--config-dir' || a === '--since') {
      const v = argv[++i]
      if (v === undefined) throw new InputError(`missing value for ${a}`)
      if (a === '--bench') o.bench = resolve(cwd, v)
      else if (a === '--config-dir') o.configDir = resolve(cwd, v)
      else if (/^\d{4}-\d{2}-\d{2}$/.test(v)) o.since = v
      else throw new InputError(`--since wants a date as YYYY-MM-DD, not "${v}"`)
      continue
    }
    if (a.startsWith('-')) throw new InputError(`unknown option: ${a}`)
    o.logs.push(resolve(cwd, a))
  }
  if (o.logs.length === 0) throw new InputError('missing the log to read (log.jsonl in the plugin data dir)')
  if (o.configDir !== undefined && o.bench === undefined) throw new InputError('--config-dir applies only with --bench')
  return o
}

export function main(
  argv: readonly string[], env: NodeJS.ProcessEnv = process.env,
  write: (s: string) => void = (s) => process.stdout.write(s), error: (s: string) => void = (s) => process.stderr.write(s),
): number {
  try {
    const o = parseArgs(argv, process.cwd())
    if (o === 'help') {
      write(`${HELP}\n`)
      return EXIT_OK
    }
    for (const f of o.logs) if (!existsSync(f)) throw new InputError(`${f}: log not found`)
    const log = parseLog(o.logs.map((f) => readFileSync(f, 'utf8')), o.since !== undefined ? { since: o.since } : {})
    const f = summarizeField(log)
    const comparisons = new Map<string, Comparison[]>()
    let bench: { dir: string; warnings: string[]; notes: string[] } | undefined
    if (o.bench !== undefined) {
      const b = benchRules(o.bench, { ...(o.configDir !== undefined ? { configDir: o.configDir } : {}), env })
      bench = { dir: o.bench.startsWith(`${ROOT}/`) ? o.bench.slice(ROOT.length + 1) : o.bench, warnings: b.warnings, notes: b.notes }
      for (const c of f.configs) comparisons.set(c.config, compare(c, b.rules))
    }
    if (o.json) {
      write(`${JSON.stringify({ ...f, configs: f.configs.map((c) => ({ ...c, bench: comparisons.get(c.config) ?? null })), bench: bench ?? null }, null, 2)}\n`)
    } else write(renderField(f, comparisons, bench))
    return EXIT_OK
  } catch (err) {
    if (err instanceof InputError) {
      error(`field-report: ${err.message}\n`)
      return EXIT_USAGE
    }
    throw err
  }
}

const isMain = import.meta.main ?? (process.argv[1] !== undefined && resolve(process.argv[1]) === fileURLToPath(import.meta.url))
if (isMain) process.exitCode = main(process.argv.slice(2))
