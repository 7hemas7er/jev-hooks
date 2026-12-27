# Limitations

- **A 4B model.** Spark-X2.5-4B answers with a single letter and no reasoning, reads
  literally, handles negations poorly, and scores 0.50 on rizzo-flow's own
  rule-application test. The questions are written around that, and it still misses
  things a human reviewer would not.
- **A small, synthetic, single-author bench.** 239 diffs in total, with 7 to 16
  positives per question (`adds_tests` aside), written and labelled by one person.
  Labels were not double-annotated, and the holdout set was written by the same author
  who wrote the dev set. The AUROCs [above](evaluation.md#the-measured-bench) can move by several points on real code.
- **Calibrated on a synthetic bench, for one backend.** Only the Spark's profile is
  calibrated (2026-09-30), per question, on 118 synthetic diffs with 7 to 12 positives
  per question (`adds_tests` aside), and checked on 121 more; `hardcoded_secret`,
  `weakens_expected` and `description_matches` keep their raw p. The probabilities fit a
  mix of problems like the bench's and read high on real commits, which have fewer. The
  thresholds were chosen on the raw p and the decisions stay on it, so the verdicts are
  those of the raw scale ([Calibration](evaluation.md#calibration)); only what is shown
  is calibrated. Another quantization
  or llama.cpp build changes the fingerprint and falls back to a provisional, uncalibrated
  profile; Jev has not been measured on the bench at all.
- **Injection resistance is partial.** Floors catch what a regex can see. A well-crafted
  injection can still lower a probability below a threshold.
- **A safety net, not a barrier.** Commits made outside Claude's Bash tool, through
  scripts or aliases, are not reviewed, and some `git add && git commit` combinations
  get an approximate diff.
- **Latency.** rizzo serializes requests: a large diff split into many chunks, or a
  second client on the same instance, makes you wait. The router is such a client when
  it shares the reviewer's instance: a review in progress makes it time out and leave
  the effort alone, and its own request can hold a review back by a fraction of a
  second.
- **The router rests on early-access APIs.** Function hooks can change between Claude
  Code releases without notice; the router was written against 2.1.283 and checked
  live on 2.1.283 and 2.1.284. Claude Code's own test kit and a fake engine under Node
  test it offline, and a weekly job runs the kit and the type check against the pinned
  and the latest release.
- **What has run live**, in order.
  The first run (2026-09-28, Claude Code 2.1.283, headless `claude -p` on Opus
  5.5 with the session at `high`, a copy of the plugin that also classifies the `sdk`
  origin, rizzo through Tailscale): a logging proxy in front of the API showed
  `output_config.effort` at `low` on both requests of a routed turn, and at `high`
  with `JEV_HOOKS_ROUTER=0`. After a turn at `low`, the next turn at `high` read
  90,727 tokens from the prompt cache, the whole previous request, with the
  per-turn-control beta on. The module loaded next to the command hooks, `e.effort`
  was there with the session's setting, the `claude-opus-5-5` id matched
  `only_models`, and `turn.start` carried the prompt's text. The classification took
  about 0.7 s through Tailscale; the first request of the session took longer than
  `timeout_ms` and left that turn as it was. `CLAUDE_EFFORT` in a Bash command shows
  the session's effort, not the one the router sets for a request. Later sessions
  checked the `claude-fable-5-1` id and a prompt typed in the interactive composer.
  On 2.1.284 a copy with a broken module (`on('turn.stepX', …)`) was refused at load
  ("hooks module … failed to load" in the debug log) while the commit hook of the same
  plugin still fired and denied a commit. Esc pressed while the router waited for a
  slow backend (a staged copy with `timeout_ms` raised to 8 s, the backend answering
  in 6 s) ended the wait at once: `prompt.submit` settled 30 ms after the cancel, the
  classification's request never completed, the composer got the prompt back, and the
  next prompt was classified and routed as usual, with no rest period. A sensitive
  option set in `/plugin` reaches the module too: with `router_api_key` saved as a
  wrong value (kept out of `settings.json`, in Claude Code's secure storage) the next
  prompt got `router: key rejected by the backend (HTTP 401)`, although the key file
  held the right key. The dialog cannot empty a sensitive value once saved (an empty
  field means "unchanged", on 2.1.284): to change `router_api_key`, type the new one.
  Last, on 2.1.284 (2026-09-29), Sonnet 5.5 in two arms of two headless turns each,
  without MCP servers, against a fake backend: with the router the first request
  carried effort `low` and the second `high`, each as a `role: "system"` message in the
  conversation under the per-turn-control beta, and `system/init` reported
  `per_turn_effort_active: true`; without it both stayed at `high`. The second turn
  read the same 27,547 cached tokens in both arms, so the change of effort cost
  nothing in cache. Neither arm read the whole previous request back: a new
  `claude -p --continue` process does not rebuild the prefix byte for byte.
  Fable 5.2 (2026-12-01, Claude Code 2.1.333): no session on it had ever changed
  effort, so a test plugin with one `turn.step` hook set the effort of five one-word
  turns of a single headless session, without MCP servers: the session's `high` twice,
  then `low`, `high` again and `medium`. `system/init` reported
  `per_turn_effort_active: true`, the transcript recorded each request at the effort
  the hook set, and each of the three changed requests read the whole previous request
  from the cache (26,598 of 26,602 tokens, 26,661 of 26,665, 26,677 of 26,681). The
  same session on Opus 4.8, which has no per-turn effort, read 0 tokens at `low` and at
  `medium`: the run can see a cleared cache. One short session, a prefix of 26,000
  tokens; the answers' quality at a lower effort was not measured, on Fable as on the
  other models.
  Opus 5.6 (2026-12-22, Claude Code 2.1.353 to 2.1.355) has had no run of its own. It
  is in `only_models` on two grounds. The API's page on
  [per-message effort](https://platform.claude.com/docs/en/build-with-claude/effort-per-message)
  lists `claude-opus-5-6` among the models where a change of effort keeps the cache.
  And the transcripts of real sessions on two machines agree: each of the 790
  main-loop requests on Opus 5.6 carries a per-turn effort, as on Opus 5.5 and unlike
  Opus 4.8, and in the five places where the effort changed between two requests of a
  session (changed by the session, not by the router, which did not list the model)
  the second request read at least 0.9 of the first one's prompt from the cache. Five
  changes are few; the cache guard watches the rest.
  Sonnet 5.6 (2026-12-27) is in `only_models` on less. The same page lists
  `claude-sonnet-5-6`, and each of its 546 main-loop requests in the transcripts of
  the same two machines carries a per-turn effort, but in none of those sessions did
  the effort change between two requests: nothing here has yet shown the cache
  surviving a change on this model. The first session the router lowers is that
  check, and the cache guard turns the router off for the session if it fails. By the
  same day the changes of effort seen on Opus 5.6 had grown to 26, each read from the
  cache.
- **Quality at the lowered effort is not shown.** A pilot on 2026-12-15 ran six tasks
  on Opus 5.5 twice, once at the session's `xhigh` and once with the effort the router
  would set (`medium` for two questions about this code base and two small edits,
  `high` for a bug with its failing test's output and a feature), each in its own copy
  of the tree, the effort set per turn by a hook as the router sets it. Every request
  of all twelve runs ran at its arm's effort. Both arms passed all six: the code tasks
  against the tests of the real commit that the request determines, the answers
  against audited facts read by a blind judge. The lowered runs cost $5.24 against
  $6.85 and wrote 37% fewer output tokens. Six tasks that both arms pass rank nothing:
  they are too easy to show a loss, and a set that could show one has not been run.
- **The beta is invisible.** The plugin cannot tell whether the per-turn-control beta
  is active. The cache guard notices a cleared cache only after the fact: two turns
  that each paid for the whole context again.
- **The router's thresholds are not fitted.** Its questions are measured on 240
  labelled prompts, but the thresholds were set by hand, and `underspecified` does not
  separate ([Measured, not fitted](router.md#measured-not-fitted)).
- **The subagent router rests on early-access APIs too, and on a small sample.** It
  needs Claude Code 2.1.294 or later, where `agent.spawn` can set a subagent's model;
  it was checked live on 2.1.294 (an Agent tool spawn and workflow agents moved to
  Haiku 5.5, a design agent left on Opus). Its route rests on 52 code claims and
  208 labels with known answers and on 31 real task kinds, all from this repository; the
  0.4 threshold is not fitted, and one real task in 31 was moved wrongly
  ([Measured, not fitted](agents.md#measured-not-fitted)).
- **A moved workflow agent believes it is the parent's model.** Its system prompt was
  built for the parent's model before `turn.step` changed the request, so it may say it
  is Opus while Haiku answers; the API response's model is what counts.
- **Platforms.** Developed on Linux; CI runs Node 22.18 and 24 on Ubuntu. Windows is
  untested (the hook launcher is a bash script; the router needs no bash, but it has
  not been tested there either).
