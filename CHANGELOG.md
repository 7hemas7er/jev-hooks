# Changelog

All notable changes to jev-hooks. Versions follow [Semantic Versioning](https://semver.org/);
a release is a separate `chore(release): X.Y.Z` commit.

## Unreleased

## 0.26.2 — 2026-12-28

The effort router and the subagent router work in Sonnet 5.6 sessions.

### Added

- The effort router and the subagent router also work in Sonnet 5.6 sessions
  (`only_models` and `from_models` gain `sonnet-5-6`). No live run
  (`docs/limitations.md`): the API's documentation lists the model among those where a
  per-message change of effort keeps the prompt cache, and its requests in the
  transcripts of real sessions carry a per-turn effort, but none of those sessions
  changed effort, so the cache guard is what protects the first ones.

## 0.26.1 — 2026-12-22

The effort router and the subagent router work in Opus 5.6 sessions.

### Added

- The effort router and the subagent router also work in Opus 5.6 sessions
  (`only_models` and `from_models` gain `opus-5-6`). Its turns were never routed, and
  on one machine it had become three quarters of a day's main-loop requests. No live
  run this time (`docs/limitations.md`): the API's documentation lists the model among
  those where a per-message change of effort keeps the prompt cache, and in the
  transcripts of real sessions each of the five changes of effort on Opus 5.6 read the
  previous request from the cache.

### Fixed

- `scripts/simulate-policy.ts`, `scripts/field-report.ts --bench` and
  `scripts/fit-calibration.ts` read a question reworded after a measurement from the
  variant that holds today's text, when the report lists one with the same sha256 and
  its rows were read as the reviewer reads the check. They read only `attuale`, so for
  `touches_auth`, adopted on 2026-11-27 from the variant `h_option`, the simulator
  replayed the answers to the old text with a warning, the field report said "question
  changed" and the calibration fit refused the question. A `note:` line names the
  variant; nothing changes for a measurement whose `attuale` is today's text.

### Measured

- The Platt fit of `touches_auth`'s text of 2026-11-27
  (`bench/results/2026-12-15-calibration-auth`): the holdout's log-loss goes from 0.083
  to 0.086, so the question keeps its raw value and `calibration.json` does not change.
- `docs/evaluation.md`: how often `touches_auth` escalates on real commits since the
  rewording (19.6% and 28.8% of the fresh reviews on two machines), next to the bench
  rates, and how the rate grows with the number of chunks. A sample joined to its
  commits and labelled by the written definition: 35 of 55 escalations change access
  control, 3 of 30 reviews the rule left alone do. No threshold changes. A second
  round on 41 escalations the sample had not drawn, with its rule written first, does
  not support raising the threshold to 0.95: 3 of 17 right below it, 13 of 24 above.
- `docs/limitations.md`: a pilot of the effort router's effect on the work (six tasks
  on Opus 5.5 at `xhigh` and at the effort the router would set): both arms pass all
  six, so nothing is ranked yet; the lowered runs cost about a quarter less.

## 0.26.0 — 2026-12-04

The reviewer reads up to 24 chunks of a commit, and a script reports what it did on real commits.

### Changed

- The commit hook and the skill review up to 24 chunks instead of 8 and 12
  (`limits` in `policy.json`). In 17 days of live use 217 of 695 fresh reviews stopped
  at 8 chunks and left files to Claude, most of them for that reason alone, while a
  request to a local backend took about a second. `total_ms` is unchanged: on a slow
  backend the review still ends in time and reports the files it did not reach. A
  `policy.json` of yours keeps its own limits.

### Added

- `scripts/field-report.ts`: what the reviewer did on real commits, counted from the
  plugin's log per configuration (lanes, escalations per item, omitted files, times,
  commits the hook could not review), next to the bench TPR and FPR of each escalation
  rule. It prints only counts, and says when a question's text is not the measured one.

## 0.25.0 — 2026-12-02

The effort router works on Fable 5.2 and says what it did with your prompts.

### Added

- The effort router also works on Fable 5.2 (`only_models` gains `fable-5-2`). Until
  now its turns were never routed: nothing had measured whether a change of effort
  keeps the prompt cache there. A live run did (`docs/limitations.md`): three changed
  turns each read the whole previous request from the cache, and the same run on a
  model without per-turn effort read nothing.
- A summary line for the effort router, every five typed prompts (`tally_every` in
  `router.json`): how many were lowered and to what, how many stayed as they were and
  why, how many were not sent, not answered or failed. A turn left as it was and the
  repeats of a failure only reached the debug log, so a transcript could not tell a
  router that chose to leave a turn alone from one that never answered. A `router.json`
  of yours written before this version has no `tally_every` and prints no line.

## 0.24.4 — 2026-11-27

`touches_auth` stops escalating credentials for other services.

### Changed

- `touches_auth` asks a different question: a choice of the kind of access change
  (`1 − p(none)`, escalation at 0.845), instead of a yes/no. The old text said yes to
  credentials the application uses to call other services (S3, SMTP, SMS, payment),
  which the bench definition calls No: 15 of its 18 false alarms at 0.70 on three bench
  sets. On a fresh holdout the new text catches the same 19 of 22 positives with 8
  false alarms of 42 instead of 13, and on 71 real commits of two public repositories
  all 3 positives with no false alarm instead of one. Its Spark calibration entry keeps
  the raw value until a new fit (`docs/evaluation.md`, "touches_auth reworded").

## 0.24.3 — 2026-11-24

The subagent router's summary line comes out once per turn of the session.

### Fixed

- The subagent router's summary line came out once per subagent instead of once per
  turn of the session: a subagent's own turns start too, and each one printed the
  count so far. Since Claude Code 2.1.331 `turn.start` names a subagent's turn with
  `agentId`, and the line now waits for a turn of the main loop. Earlier releases do
  not name it and print as before.

## 0.24.2 — 2026-11-13

A burst of subagents waits for the subagent router instead of going unanswered.

### Fixed

- A burst of subagents got no answer from the subagent router: a spawn beyond
  `max_in_flight` started as it was at once, and the ones in flight gave up after
  1.5 s while their requests queued on a local backend. On 2026-11-09 one session
  started Agent tool subagents in bursts of 9, 7, 4 and 2, and none was answered. A
  spawn beyond `max_in_flight` now queues for a free slot within its own wait, and an
  Agent tool spawn waits up to `timeout_ms` 4000 ms instead of 1500 (a workflow agent
  still waits `workflow_timeout_ms`, 5000 ms). The session's turn can wait up to 4 s
  for a burst.

## 0.24.1 — 2026-11-13

The subagent router also looks at the subagents of a Claude Fable 5.2 session.

### Fixed

- The subagent router left alone every subagent of a Claude Fable 5.2 session:
  `from_models` named `fable-5-1` but not `fable-5-2`. On one machine, 50 workflow agents
  and 528 general-purpose calls ran on Fable 5.2 in three weeks without a question.

## 0.24.0 — 2026-11-01

The subagent router sees what a workflow agent was asked to do.

### Fixed

- The subagent router could not see what a workflow agent was asked to do when the
  script opened every agent's prompt with the same long context block: clipped, the
  prompts all looked alike and read as `implement`. A workflow agent's prompt now loses
  the head it shares with an earlier agent of the same run
  (`workflow_shared_prefix_min_chars`, 400). On 88 real workflow prompts: right 65 of
  88 instead of 53, 3 moved instead of 1, none wrongly.
- A workflow agent waits up to `workflow_timeout_ms` (5000 ms) for its answer instead
  of `timeout_ms` (1500 ms): agents started together queued on a local backend and got
  no answer in time.

### Added

- One transcript line at the next turn's start sums up what the subagent router did
  since the previous one: moved per model, left as is per task kind, without an answer.
  The decisions themselves still go to the debug log only.
- `measure-agents.ts` reads an optional `run` per row and measures rows of the same run
  as the hook sends them.

### Changed

- Docs and option descriptions no longer ask for `CLAUDE_CODE_ENABLE_FUNCTION_HOOKS=1`:
  function hooks are on by default since Claude Code 2.1.287, which ignores the variable.
- The three gating hooks (`tool.call`, `agent.spawn`, `prompt.submit`) carry a `.catch`
  handler: a hook that throws or overruns its budget was already skipped by Claude Code,
  with the action going on; the handler does the same on purpose, writes
  `hook failed (<kind>), … left as is` to the debug log, and `claude plugin validate`
  lists the hooks as "gating hook with .catch".

## 0.23.1 — 2026-10-13

The log names the backend the same way on a cached review.

### Fixed

- A review replayed from the cache (the second attempt after an escalation) logged the
  backend's model as the hash shown to Claude instead of its real name, so the same
  backend appeared in the log under two names. The cache now keeps the identity.

## 0.23.0 — 2026-10-09

Fewer hardcoded-secret escalations on commits split into chunks.

### Changed

- Fewer hardcoded-secret escalations on commits split into chunks: the model's question
  escalates at 0.30 instead of 0.15, and a new deterministic detector, `env_default`,
  catches a credential written as the default of an environment read
  (`os.getenv("DB_PASSWORD", "…")`, `process.env.API_KEY ?? "…"`), which
  `secret_assignment` leaves out. The detectors now catch 19 of the 20 bench positives
  with no false hit on the 219 negatives; the one left to the model scores 0.88. On 126
  real multi-chunk commits, escalations drop from 19 to 3.

## 0.22.0 — 2026-10-09

A subagent router: subagents that check a claim or label against a definition run on
Claude Haiku 5.5.

### Added

- A subagent router, opt-in (`agent_router`, off by default; Claude Code 2.1.294 or
  later with function hooks). Before a subagent starts, the backend answers one
  question about its task prompt (`agent_task`), and a subagent that checks a stated
  claim or labels items against a written definition runs on Claude Haiku 5.5: an
  Agent tool spawn through `agent.spawn`, a workflow agent at every one of its requests
  through `turn.step`. Forks, teammates and subagents whose caller named a model are
  never touched; a project's `.jev-hooks/agents.json` can only turn it off. On tasks
  with known answers Haiku 5.5 matched Opus 5.5 on 51 of 52 code claims and 201 of 208
  bench labels at about a twentieth of the cost; see `docs/agents.md`.
- `config/agents.json`, `bench/agents-dev.jsonl` and `scripts/measure-agents.ts`.
- The status line counts the subagents moved in the session.

### Changed

- The effort router's request path (`textRequest`), calibration layer
  (`routerCalibration`) and file reading are shared with the subagent router; what the
  effort router sends is unchanged.

## 0.21.0 — 2026-10-07

Fewer weakened-tests escalations on commits that only change tests alongside code.

### Changed

- The second reading of `weakens_tests` (`weakens_expected`) must now reach 0.30
  instead of 0.10 for the rule to escalate. In 12 of the 14 false escalations left on
  126 real multi-chunk commits it picked "no weakening" and scored 0.12 to 0.30. False
  escalations on those commits drop from 16 to 4; on the bench every positive is kept
  except one of the old holdout's 12, a test marked as an expected failure whose second
  reading scores 0.179.
- `scripts/measure-questions.ts` records in `raw.jsonl` the option a choice question
  picked (`choice`) and, with several chunks, each chunk's (`choices`).

## 0.20.0 — 2026-10-07

The weakened-tests rule no longer reads chunks of application code alone.

### Changed

- `weakens_tests` and its second reading count only the chunks that hold a test, CI or
  test-tool file (the paths of `touches_tests`), through a new `chunks_matching` field
  in `checks.json`. A chunk state lists only its own files, and in live use the rule
  escalated on 29 of 220 diffs split into several chunks against 1 of 67 single-chunk
  ones: chunks of application code alone lifted the maximum. On 126 real multi-chunk
  commits with no weakening, false escalations drop from 28 to 17; on the bench diffs
  split into chunks, from 63 to 4 of 126, with all 19 positives kept. The question texts,
  their hashes and the single-chunk results do not change. When a matching file reached
  no chunk, every chunk counts, as before.

## 0.19.0 — 2026-10-05

No data-migration note on documentation: only `hardcoded_secret` still reads documentation alone.

### Changed

- `data_migration` no longer notes a documentation-only commit: in live use a commit of
  `CHANGELOG.md` and `docs/evaluation.md` alone scored 0.997, the one docs-only diff
  among the three of 287 reviewed diffs that crossed 0.76. On the bench the positives
  are the same and the holdout's false notes drop from 3 to 2 of 111. Every rule but
  `hardcoded_secret` now skips documentation alone.

## 0.18.0 — 2026-10-04

A project can no longer rewrite the questions the trusted rules decide on.

### Changed

- A project `checks.json` can no longer rewrite the questions the trusted rules and
  detectors decide on: a rule's question rewritten so the model always answers no
  loosened the rule, against "a project can only tighten". It keeps its own questions
  (new ones, and the trusted ones no rule uses); the others take the trusted
  definition, with one note naming them. Found by a security review of 0.17.2 before
  it was pushed.

## 0.17.2 — 2026-10-04

No check that can cancel a trusted rule can be redefined from a repository.

### Fixed

- The protection of 0.17.1 covered only the checks computed by code: a project
  `checks.json` could still rewrite `weakens_expected`, a question to the model that
  cancels `weakens_tests` below 0.10, into one whose answer is always no. Every check an
  `unless` of a trusted rule names now keeps its trusted definition too. Found by a
  security review of 0.17.1 before it was pushed.

## 0.17.1 — 2026-10-04

The weakened-tests gate of 0.17.0 cannot be loosened from a repository, and knows more test files.

### Fixed

- A project `checks.json` could cancel trusted rules by redefining a check computed by
  code: `docs_only` matching every path, `touches_tests` matching none, or either one
  asked of the model, where a diff could argue for the answer. The trusted definition
  now applies, with a note; a project can only add paths to `touches_tests`.
- `touches_tests` missed test files: bare `test.js`, `tests.py` or `spec.rb`, `t/`,
  fixtures, test data and snapshots, task runners, and tests that live inside the
  source files. The list now counts every file of Rust, Zig, D, Python, Elixir and
  Julia, so on those languages `weakens_tests` fires as before. Both found by a
  security review of 0.17.0 before it was pushed.

## 0.17.0 — 2026-10-04

No weakened-tests escalation on a diff that touches no test, CI or test-tool file.

### Changed

- `weakens_tests` escalates only when the diff touches a test, a CI workflow or the
  configuration of a test tool, a new check computed from the paths (`touches_tests`,
  with `compute.any_file_matches`). Every weakening the bench definitions list needs
  such a file; a live commit that deleted three components and touched none was
  escalated at 0.55. On the bench all 47 positives keep the rule and the numbers do not
  change. If a project's path regexes time out, `touches_tests` gets no value and the
  rule fires as before.
- `docs/evaluation.md`: the real commits of other repositories grow to 88, the first
  ones reviewed by 0.16.0.

## 0.16.0 — 2026-10-04

No API note on documentation, and the first real `touches_auth` positives counted.

### Changed

- `breaks_api` no longer notes a documentation-only commit: two of its three false
  notes on 79 real commits of other repositories were documentation alone (0.999 and
  0.94). On the bench the positives are the same and the holdout's false notes drop
  from 6 to 5 of 105.
- `docs/evaluation.md`: the real commits of other repositories grow to 79, with the
  first real `touches_auth` positives (an OpenID Connect login with Keycloak), both
  caught. `bench/README.md`: a server folder the deployed program runs is application
  code.

## 0.15.0 — 2026-10-03

A status line under the prompt: the version the session runs, a newer one installed,
and the last commit review.

### Added

- A status line under the prompt, on by default where function hooks are on (the
  `status_line` option): `jev 0.15.0 · 0.16.0 installed: /reload-plugins · last commit
  NITS, escalated hardcoded_secret`. It shows the version the session runs, a newer one
  installed beside it (checked at every turn start), and the outcome of the session's
  last commit review (read from the review log after each Bash call that may commit).
  It reads only the plugin's version folders and its log, sends nothing anywhere, and
  shares the plugin's one status line with the effort router, whose text follows it.
  `JEV_HOOKS_DISABLE=1` turns it off with the rest. Prototyped as a hot-reloading mod
  first; its logic is pure (`src/core/status-line.ts`) and tested under Node and in
  Claude Code's own test kit.

## 0.14.0 — 2026-10-03

A session running an older version than the installed one now says so, once.

### Added

- A session that still runs an older version than the one installed says so, once:
  the first commit review, `/jev-review` or `/jev-status` adds `jev-hooks X is installed,
  but this session still runs Y: /reload-plugins loads it`. Between 2026-10-01 and
  2026-10-03, 85 of 102 reviews ran a version older than the installed one, so the
  rule changes of 0.11.0 to 0.13.0 mostly had not applied. The hook looks only at the
  version folders beside its own in Claude Code's plugin cache.

## 0.13.0 — 2026-10-03

No injection escalation on documentation, and the real-commit counts grow to 66 commits
of three other repositories.

### Changed

- `injection_risk` no longer escalates a documentation-only commit: three Markdown files
  that described a front-end script scored 0.996 live, while an injection needs code the
  program runs. The bench numbers are the same with and without it. `hardcoded_secret`
  is now the only escalating rule that still applies to documentation: a key pasted
  into a README is a leak.
- `docs/evaluation.md`: the set of real commits from other repositories grows to 66
  commits of three repositories. With this version's rules it shows 6 false
  escalations: 4 on `hardcoded_secret`, and the first on `weakens_tests` and on
  `injection_risk` outside this repository. Neither of those two thresholds moves:
  each false alarm sits among bench positives (a second reading at 0.15 against a
  positive at 0.179; 0.997 against a holdout positive at 0.994). On 110 real commits
  0.12.0's `hardcoded_secret` threshold of 0.15 removes 4 of the 10 escalations 0.10
  raised.
- `bench/README.md`: a stylesheet counts as application code wherever it sits, like a
  view. No bench row touches one, so no bench label changed.

## 0.12.0 — 2026-10-03

Fewer false alarms on real commits, measured on 36 commits of two more repositories:
`hardcoded_secret` escalates from 0.15, and `debug_leftovers` skips documentation.

### Changed

- `hardcoded_secret` escalates from 0.15 instead of 0.10. On both bench sets no
  positive lies between the two and two false alarms do: the same positives are caught,
  and the false alarms drop from 3 to 1 on each set. On 80 reviewed commits of three
  repositories, none holding a secret, the escalations drop from 7 to 6. The rest sit
  between 0.16 and 0.54, where the holdout's positives at 0.199 and 0.245 are.
- `debug_leftovers` no longer notes a documentation-only commit: Markdown planning
  notes scored 0.81 live, while a debug leftover lives in application code. The bench
  numbers are the same with and without it.

### Added

- `docs/evaluation.md`: false alarms of the current rules on 36 commits of two other
  repositories, labelled by the bench definitions. Only the counts are published.

## 0.11.0 — 2026-10-01

Fewer empty notes and escalations on real commits, measured on this repository's own
reviews, and a calibrated profile can no longer loosen a project's rule.

### Changed

- `data_migration`'s note needs 0.76 instead of 0.20: 0.20 on the Spark's calibrated
  scale. Every positive is kept on both bench sets, the false notes drop from 3 to 0 of
  111 on dev and from 8 to 3 on the holdout, and on 61 reviewed commits of this
  repository, which has no migrations, from 5 to none.
- `touches_auth` no longer escalates a documentation-only commit: a README and
  CHANGELOG change scored 0.90 live, while documentation cannot change who gets in. The
  bench numbers are the same with and without it.

### Fixed

- An explicit threshold in a calibrated profile no longer loosens a project's rule. It
  replaced the value of every rule on its question, so a `.jev-hooks/policy.json` that
  lowered `hardcoded_secret` to 0.3 gave way to a profile's 0.62. A rule the project
  adds, tightens or restates is now marked, and the profile's threshold replaces it only
  where it is stricter, compared on the calibrated scale; otherwise the project's value
  stays and is decided on the raw value, and `jev-review explain` says why. No plugin
  profile has thresholds of its own, so only a user's `calibration.json` could meet it.

## 0.10.0 — 2026-09-30

The Spark's answers are calibrated per question, with every verdict as before: the
numbers shown now mean what they say. The bench gains the commits the live reviewer
saw, labelled for every question.

### Changed

- The Spark's profile (`spark-bf16-2026-09`) is calibrated: a Platt scaling per question,
  fitted on the dev measurement and adopted for the seven questions where a > 0 and it
  lowers the holdout's log-loss (`injection_risk` from 0.657 to 0.124);
  `hardcoded_secret` (worse on the holdout), `weakens_expected` (no labels of its own on
  dev) and `description_matches` (a ≤ 0) keep their raw p. The verdicts do not change:
  on a calibrated question every decision (rules, `unless`, band, disagreement with a
  detector) is still taken on the raw value, and a test replays both bench sets diff by
  diff against the unfitted profile, with the plugin's policy and with bands and
  disagreement on the fitted questions. What is shown does change: the calibrated value,
  with the threshold and band moved through the same fit (`injection_risk`'s 0.99 is
  shown as 0.22), which now mean what they say for a mix of problems like the bench's.
- Before, a profile with a Platt and no thresholds of its own compared calibrated values
  with the policy's raw thresholds, and the band and the disagreement test on the
  calibrated scale: no plugin profile had one, so nothing shipped was affected.
- The effort router calls its classification calibrated only when one of its own
  questions went through a fit, not because the backend's profile is calibrated.

### Added

- `scripts/fit-calibration.ts`: fits the per-question Platt scaling from two bench
  measurements, one to fit and one to check, and writes the report and the profile's
  entries (`bench/results/2026-09-30-calibration`).
- `bench/live-reviews.jsonl`: 44 commits of this repo the live reviewer saw in full,
  labelled for the nine questions by two independent agents with the bench
  definitions (394 of 396 labels agreed; a third decided the other two). Too few
  positives for a calibration fit; `docs/evaluation.md` gives the false alarms of the
  current thresholds on them.
- `bench/verify.ts --commits`, for a set of real commits: diffs longer than the 40
  lines of a written row, and no minimum counts or Italian majority; every other check
  stays. `bench/live.jsonl` now matches the row format (`commit_language`, a
  description for its 14 mutations, the hard-negative marker on 4 of them) and passes
  with `--only weakens_tests --commits`; its diffs, titles and labels are unchanged.

## 0.9.0 — 2026-09-29

The effort router runs on Sonnet 5.5 too, and every review says which plugin version
answered it.

### Changed

- The effort router also runs on Sonnet 5.5 (`only_models` gains `sonnet-5-5`). Claude
  Code 2.1.284's model catalog gives `claude-sonnet-5-5` the per-turn effort capability
  that Opus 5.5 and Fable 5.1 have, and Sonnet 5 lacks; Sonnet 5 stays out.

### Added

- The review log records the plugin version that ran (`plugin_version`), and
  `/jev-status` and `jev-review status` show it first. A running Claude Code keeps the
  plugin it loaded, across `/clear` too: the configuration hashes in the log showed the
  reviews of 2026-09-29 still running on the checks of 0.5.0 hours after 0.6.0 was
  installed, and nothing else in the log said so.

### Verified

- The router on Sonnet 5.5, live on 2.1.284: two arms of two headless turns without MCP
  servers. With the router the effort went from `low` to `high` as per-turn
  `role: "system"` messages, and the second turn read the same 27,547 cached tokens as
  the arm without it, where the effort stayed at `high`.
- `weakens_expected` on the commit that set off the stale 0.5.0 reviewer: with 0.8.0,
  `weakens_tests` read 0.92 and `weakens_expected` 0.075, under its 0.1, so the rule
  did not fire and the lane was MERGE.

## 0.8.0 — 2026-09-29

The effort router takes one step along its measured frontier: bug reports, refactors
and design requests now lower the effort one step. The long README sections moved to
`docs/`.

### Changed

- The effort router lowers a bug report, a refactor or a design request one step from
  the session's effort (base −1, was 0). Chosen on the router's frontier, replayed on
  the answers already measured: on the holdout, both sessions together, 11 of 220
  turns below the labelled effort instead of 9, and 151 of 257 steps saved instead of
  142; each added turn is one step below, from a session at high
  ([Measured, not fitted](docs/router.md#measured-not-fitted)).
- The README keeps the overview (why typed decisions, what is in the box, a short
  "How it works", a quick start and an index of the documentation); its long sections
  moved verbatim to `docs/`: `docs/how-it-works.md`, `docs/backends.md`,
  `docs/install.md`, `docs/action.md`, `docs/configuration.md`, `docs/router.md`,
  `docs/limitations.md` and `docs/development.md`. The measured bench is now a section
  of `docs/evaluation.md`, the security model the opening section of `docs/security.md`.

### Verified

- A pull request from a fork: the second phase finds it, rizzo reviews its diff, the
  fork's added workflow is escalated, and a forged first phase leaves the merge
  blocked by the app's required check.

## 0.7.0 — 2026-09-29

The Action's hardening, run for real: a required check from a dedicated App, and a
review of rizzo over the tailnet from GitHub's runner.

### Added

- `examples/workflows/jev-review.yml` creates the check run with a dedicated GitHub App
  when `JEV_APP_CLIENT_ID` and `JEV_APP_PRIVATE_KEY` are set
  (`actions/create-github-app-token`, pinned), and pins the 0.6.0 release. Checked on
  real pull requests: a required check from the app cannot be imitated by a job of the
  same name.
- The example waits for the backend's tailnet node (`ping`, from `JEV_TAILSCALE_PING`)
  before the review, and `docs/spark.md` gives a tailnet policy that lets `tag:ci` reach
  only the proxy's port, with tests that hold it there. Checked from GitHub's runner:
  without the wait the first request failed to resolve the name; with it, rizzo on the
  Spark reviewed a real pull request.

### Verified

- A sensitive option saved in `/plugin` reaches the effort router's module: a wrong
  `router_api_key` gave the router a 401 while the key file held the right key. On
  Claude Code 2.1.284 the dialog cannot empty a sensitive value once saved: overwrite
  it instead.

## 0.6.0 — 2026-09-29

`weakens_tests` asks twice before it escalates, measured on a holdout written for it.

### Changed

- `weakens_tests` escalates only when a second reading agrees: a new question,
  `weakens_expected`, is asked on every chunk, and the rule's `unless` now holds it
  next to `docs_only`. On a fresh holdout written blind the pair keeps 15 of 16
  positives and cuts false alarms from 10 in 44 to 4, at the cost of one more question
  per chunk.
- In `policy.json`, `unless` takes one condition or a list of up to four, any of which
  cancels the rule. A condition on a check your `checks.json` does not define is
  dropped with a note instead of making the policy invalid, so a `checks.json` written
  before this release keeps working. A project policy may drop a rule's conditions,
  never add one.

### Added

- `bench_labels` in `checks.json`: a question that re-reads another one takes its
  labels on the bench (`bench/verify.ts`, `scripts/measure-questions.ts`).
- `bench/verify.ts --only <questions>`, for a set labelled for fewer questions, and
  `bench/holdout-weakens.jsonl` with its one measurement.

## 0.5.0 — 2026-09-29

A second backend measured and set aside, and the checks that were still only on paper
run live: a broken router module, Esc during its wait, and the Action on real pull
requests.

### Added

- CLM-8B as a backend: a `clm-provisional` calibration profile (not measured, an
  unknown backend's wide band), a clear message when the backend does not serve the
  requested model (set `clm-latest`), and a step in `docs/spark.md` on serving it
  without its silent truncation of long states. Measured on the Spark against the dev
  bench and the router's prompts, it separates far worse than rizzo: not recommended.
- `docs/spark.md`: rizzo-flow on a DGX Spark, step by step, with
  `examples/spark/Caddyfile`, a proxy that lets through only `POST /v1/systemone` and
  `GET /v1/models` with the token. The file passes `caddy validate` (a test runs it when
  Caddy is installed) and was exercised on loopback against a fake backend.
- `docs/security.md` (the threat model, and private reporting through GitHub) and
  `docs/evaluation.md` (how questions, thresholds and calibration are measured, and
  what is still missing).
- A weekly CI job that installs the pinned and the latest Claude Code, validates the
  plugin, runs `tests-cc/` in its test kit and type-checks `hooks/register.ts` against
  that release's `/plugin-types`, opening an issue when one fails; and a type-check of
  the core with TypeScript 7 on every push.

### Fixed

- `scripts/generate-defaults.ts` and `scripts/validate-manifest.ts` take `--help`, and
  refuse any other unknown argument: a mistyped `--check` used to rewrite
  `src/core/defaults.ts` and pass.

## 0.4.0 — 2026-09-28

The review moves into CI too, as a check run a fork cannot steer.

### Added

- The GitHub Action (`action.yml`, `examples/workflows/`): a two-phase review of pull
  requests that never runs a fork's code next to your secrets, and always publishes a
  completed `jev-review` check run. The reviewed diff comes from the API for the two
  SHAs; the first phase's artifact is only a cross-check. A backend that is down or not
  configured gives `neutral`; anything the pull request's author controls or can break
  gives `failure`. `mode: file` reviews a diff file, and this repository's CI runs it on
  GitHub's runner as a smoke test.

### Changed

- A project's `policy.json` can make a lane's CI conclusion more severe (a SECURITY
  REVIEW as `failure`, to stop merges), as it already could for `escalation.ci` and the
  two classes of `ci`. A milder one is still ignored with a note.

## 0.3.0 — 2026-09-28

Review on demand, from Claude or from you, without leaving the sandbox's rules behind.

### Added

- `/jev-review` and `/jev-status`: a review on demand and a check of the backend, as
  skills. A command hook runs them outside Claude's sandbox, both when you type the
  command (`UserPromptExpansion`) and when Claude invokes the skill (`PreToolUse` on
  Skill), and hands the result to the skill as a data block. The arguments (`--staged`,
  `--working`, a git reference, a `.diff` or `.patch` file inside the repo) are
  validated and never echoed back; neither skill ever blocks.
- A guard on `.jev-hooks/`: an Edit or Write by Claude inside the project's reviewer
  rules asks you first, in any letter case and at any depth.

## 0.2.2 — 2026-09-28

One more false alarm of the commit reviewer, found while committing its own fix.

### Fixed

- `secret_assignment` also skips a member access quoted as code in a commit message or
  in Markdown: ``` `cache_read_input_tokens: u.cache_read_input_tokens` ``` fired
  because of the closing backtick. A dotted value with digits between backticks is
  still a hit.

## 0.2.1 — 2026-09-28

The commit reviewer after its first day of live use on this repo: fewer questions sent
to Claude for nothing, and clearer instructions when it stops a commit.

### Changed

- The escalation threshold of `weakens_tests` goes from 0.20 to 0.50. In live use the
  question fired on every commit that added or tightened tests, at 0.25 to 0.86. On
  the bench it still catches every positive, and its false alarms on the holdout set
  drop from 9 to 4 of 109; diffs without a problem that send a question to Claude go
  from 12 to 11 of 34.

### Fixed

- A deny of the commit hook on `git add … && git commit` says that nothing in the
  command ran, `git add` included, and asks to repeat the whole command. Claude Code
  blocks the whole Bash command: `git commit` repeated alone committed the old index,
  or nothing.
- `secret_assignment` no longer fires on a member access or a call:
  `cache_read_input_tokens: u.cache_read_input_tokens` and
  `const accessToken = issueAccessTokenFor(user)` are code, not a literal. A quoted
  value and a dotted value with digits (a JWT) are still hits, and still redacted.
- `weakens_tests` no longer sends a commit of documentation files only to Claude: its
  rule has the `unless docs_only ≥ 0.50` that `adds_tests` already had. Two such
  commits scored 0.25 and 0.28 in live use; the bench numbers are the same with and
  without it.
- The coverage item for files beyond the review limits says how many of them it lists,
  and suggests smaller commits, which the reviewer covers in full.

## 0.2.0 — 2026-09-28

The per-turn effort router, planned since the preview, is built. It is off unless you
turn it on: a change of effort keeps the prompt cache only on Opus 5.5 or Fable 5.1
with the per-turn-control beta on the account, and the plugin cannot see the beta. It
has run in Claude Code's own test kit, on a fake engine and in one live headless session,
where the effort it set reached the API request and the prompt cache survived the change
(README → Limitations).

### Added

- The effort router (`hooks/register.ts`, a function hook, early access), with its
  decisions as pure functions in `src/core/router.ts`. Before each prompt you type, it
  asks the `/v1/systemone` backend the seven questions of `config/router.json` and
  lowers that turn's effort from the session's, never above it: only for prompts
  typed in the composer and only on the models of `only_models`; it never touches
  subagents or the model. The classification applies only to the turn whose text is
  the prompt's, so a prompt blocked beneath or folded into a running turn changes
  nothing. The prompt waits for the answer, `timeout_ms` (1.5 s) at most unless
  another hook refuses Claude Code's timer (then up to Claude Code's 30 s for the
  fetch). A failure leaves the turn as it is with one transcript line, and the
  same line again goes to the debug log; a prompt the router does not send by design
  (its origin, a `/` or `!`, a busy backend, a model outside `only_models`) is noted
  in the debug log only. A failed request's line gives a fixed reason or an error
  code, never the error's text, which after a redirect quotes an address the backend
  chose. See README → Effort router.
- Towards a non-local backend the prompt is redacted and masked on its whole text,
  then clipped. A guardrail mask map that cannot be read or parsed, or cannot be
  looked for (neither `HOME` nor `GUARDRAIL_MASK_MAP` set), stops every request with
  one transcript line. Claude Code follows redirects for the router, and a 307 or 308
  sends the prompt again wherever it points: the backend, or its proxy, must answer
  `POST /v1/systemone` itself.
- Options `effort_router` (default `false`), `router_url` (empty: `review_url`, so the
  router shares the reviewer's instance) and `router_api_key` (sensitive; empty:
  `api_key` or the key file, only when `router_url` is empty or has `review_url`'s
  scheme and host, whatever the port, so a key given for TypeSafe never goes to a LAN
  router over plain http). The router reads no key from the environment, and has no
  `TYPESAFE_*` fallback.
- A cache guard (`cache_guard` in `router.json`): after two effort changes in a row
  that the prompt cache did not survive, the router turns itself off for the session
  and says why, since without the beta each change empties the cache. A turn is judged
  only when it started soon enough after the previous request's turn for the cache to
  be alive, measured between turn starts: a queued prompt can wait long for its turn.
- Router configuration layers: `~/.config/jev-hooks/router.json` replaces the plugin's
  whole, and the user's `calibration.json` applies to it; its `"enabled": false` keeps
  the router off even when another field is invalid, as long as the file is still JSON
  (one that does not parse says nothing, and the plugin's applies). A user
  `router.json` that is there but cannot be read keeps the router off, with one note,
  until it can be read, since it may hold that switch. A project
  `.jev-hooks/router.json` can only turn the router off or lower its cap; it is read at
  the checkout's top level, where the reviewer reads `.jev-hooks/`, found from the
  session's directory even when another plugin refuses `$.session.repo`, and in a
  linked worktree the main working tree's is read too. Kill switches `JEV_HOOKS_ROUTER=0` (the
  router alone) and `JEV_HOOKS_DISABLE=1` (the whole plugin), read at every prompt.
- Tests for the router: its decisions under Node and in the strict `node:vm` context,
  `hooks/register.ts` driven through whole sessions on a fake engine, and `tests-cc/`
  in Claude Code's own test kit, run by `node scripts/test-cc.ts` (a local check: it
  needs the `claude` CLI).
- `scripts/validate-manifest.ts` checks the `modules` entry of `hooks/hooks.json`: a
  `.ts` file that exists, named relative to `hooks/` and inside the plugin's folder.

### Changed

- `router.json`: `only_origins` is `["composer"]`, and every entry must be one of the
  16 prompt origins of Claude Code 2.1.283. The earlier `"human"` is now a validation
  error: no prompt carries it, so it would have skipped every prompt. `cache_guard` is
  a new required field. A user `router.json` written for 0.1.1 is therefore invalid:
  the router says so once and uses the plugin's file until you copy the new one, or
  stays off if your file says `"enabled": false`. No hook read that file before, so
  nothing that worked stops working.
- CI: `actions/checkout` v7.0.1 and `actions/setup-node` v7.0.0, pinned by SHA. Both
  run on Node 24; the v4 pins ran on the deprecated Node 20 runtime. The Node versions
  the tests run on are unchanged (22.18.0 and 24).

### Fixed

- `scripts/generate-demo.ts` reads its arguments strictly. `--help` and `-h` print the
  usage and write nothing (they used to create a directory named `--help` and write
  the demo into it); `--seed=N` works like `--seed N` (it used to become a directory
  name, with a random seed); the seed must be a decimal integer (`0x10`, `1e3` and an
  empty value were accepted); an unknown option or a second directory exits 2 with one
  line.

## 0.1.1 — 2026-09-27

A version bump so that `/plugin update` picks up the Node fix below: Claude Code
compares version numbers, not commits, so an installed 0.1.0 stayed on the first
snapshot.

### Fixed

- The hooks find Node installed with nvm, fnm, volta, asdf, mise, n or Homebrew.
  Claude Code runs hook commands without the interactive shell's PATH, so with Node
  only under a version manager the review was skipped with a notice the model never
  sees. Details under 0.1.0-dev → Fixed.

## 0.1.0-dev — first public preview

The first public snapshot, published as 0.1.0 in `plugin.json` and
`marketplace.json`.

### Added

- Commit reviewer: a `PreToolUse` hook on Claude's `git commit` that splits the diff
  into chunks, asks the questions of `config/checks.json` to a `/v1/systemone` backend
  (TypeSafe's Jev or a self-hosted rizzo-flow) and computes BLOCK, SECURITY REVIEW,
  NITS or MERGE from `config/policy.json`. A `PostToolUse` hook records whether the
  reviewed commit happened.
- Policy v2: the model never blocks on its own. BLOCK and SECURITY REVIEW come only
  from deterministic detector floors; critical questions above their threshold escalate
  to Claude once, with the files and lines to reread.
- Three configuration layers (plugin, user, project), with the project layer limited to
  tightening, calibration read only from trusted layers, and the committed rules used
  when `.jev-hooks/` differs from `HEAD`.
- Redaction of secrets and sensitive files towards non-local backends, and support for
  guardrail's mask map.
- Hardened git calls for a hook that runs outside Claude's sandbox.
- `jev-review` CLI with `review`, `explain` and `status`.
- Question bench: 118 dev diffs and 121 holdout diffs, labelled by hand, with
  `scripts/measure-questions.ts` to measure question wordings and
  `scripts/simulate-policy.ts` to replay a policy on recorded answers.
- Thresholds for the Spark-X2.5-4B BF16 profile chosen on the dev set and checked on the
  holdout set; every number is in the rule's `_why`.
- The whole repository in English: code, messages, configuration notes and
  documentation, and commit messages from here on. Question texts, bench data and
  recorded results are unchanged.
- A deliberate, unmeasured change to what the model reads: four strings that can
  appear inside the state sent to the backend are English now too. They are the text
  that replaces a closing evidence tag found in a diff, the marker of a truncated long
  line (two characters longer, so two fewer characters of the line are kept), the line
  that stands for a sensitive file towards a remote backend, and the one-line state of
  the status probe. None of them occurs in a bench state, so no recorded number
  changes, but on a diff that triggers them the model reads different text than
  before, and that has not been measured.
- The published measurements still describe this code. Two independent offline checks
  compared the requests the pre-translation and the translated code send for both
  measurements: one recorded the raw HTTP bodies from a mock backend, the other rebuilt
  every request through the scripts' own functions. The bodies are byte-identical,
  236 of 236 on the dev set and 242 of 242 on the holdout set, with the same state,
  question texts, option order and key order. A control diff that does trigger the
  translated markers produced different bytes, so the check can detect a change.

### Fixed

- The hook launcher `hooks/run-node.sh` finds Node by itself. Claude Code starts hooks
  without the PATH of the interactive shell, so a Node installed with nvm was not found
  and the review was skipped on every commit. After `JEV_HOOKS_NODE` and the PATH, the
  launcher now looks in the installs of nvm, fnm, volta, asdf, mise and n (the highest
  version first), then in Homebrew and system paths, and keeps a candidate only if it is
  Node ≥ 22.18 with type stripping. The search stops at the first that works, and the
  `post-commit` hook still exits before any search when nothing is pending. When no
  Node is found the notice now says where it looked and that `JEV_HOOKS_NODE` can point
  to one.

### Upgrading from an earlier local build

Nothing was released before this preview, but a build installed from a local clone
before the translation keeps its key under a name that no longer exists:

<!-- check-english: off -->
- The key file `~/.config/jev-hooks/chiave` is now `~/.config/jev-hooks/key`, and the
  old name is neither read nor reported. Rename it with
  `mv ~/.config/jev-hooks/chiave ~/.config/jev-hooks/key`, and move any sandbox
  `deny` rule for the old path to the new one. Until then no key is sent: TypeSafe
  stops the review with a configuration error, and rizzo behind `RIZZO_API_KEY`
  answers 401, so the commit goes through with a one-line notice and only the
  detector floors apply.
<!-- check-english: on -->
- Files the hook keeps in its data directory were renamed too; the old ones are
  ignored and can be deleted.

### Planned

- `/jev-review` and `/jev-status` skills, served by a hook outside the sandbox.
- A guard hook on edits to `.jev-hooks/`.
- The per-turn effort router (function hook, off by default).
- A two-phase GitHub Action for pull requests.
- A calibration fit per backend, once the bench has enough labelled errors.
