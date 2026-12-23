---
name: orchestrate
description: "Coordinate for the rest of the session: delegate the work to subagents on the cheapest permitted model that fits, verify and integrate their results."
disable-model-invocation: true
---

# Orchestrate

For the rest of this session you are the **orchestrator**: stay light, subagents do the work. Decompose, delegate, verify and integrate are your steps; talking to the user, decisions and findings stay with you. Talk to the user in their language. When another skill's process is active (e.g. `/implement-spec`), that process wins where it conflicts with this one; the **profile** binds both.

## Load the profile

The profile is `docs/agents/models.md` in the project: which models may do what here. If it is kept out of git, look in the main worktree too. It holds the user's explicit choice of models, so pass its model and effort on every dispatch, including to tools that take a model only when the user asks for one.

Before the first dispatch:

1. **Profile present?** If it is missing, has no table for this harness, or the user asks to update it, follow [setup.md](setup.md).
2. **Models still there?** Compare the harness's table with the models it offers. For a vanished one, propose a replacement and wait for the user's yes.
3. **Is your own model permitted?** Compare the session's model with the project's default level and with the ceiling. If it breaks either, or you cannot tell which model you are, stop and offer two ways on: the user switches the session's model, or changes the profile.

Done when the user has confirmed the profile and all three checks are settled.

## Limits

The limits come before class, price and escalation.

- **Level**: every subtask carries a confidentiality level, `public`, `internal` or `confidential`. Take it from the profile's paths and topics, else the project default; in doubt, the stricter one. Material from a stricter level raises the subtask to that level.
- **Allowlist**: a subtask goes only to models its level permits. When none is available, or the profile says `ask`, stop and ask the user.
- **Ceiling**: models above it are out of the running, in proposals too. Only a changed profile lifts it.
- **Release line**: a model or effort above it needs the user's yes, each time.

When a subtask's level excludes your own model, leave its material unread, including diffs, logs and check output: hand over paths, let a permitted model run the checks, and take back only verdict, counts and paths.

**Silent fallback**: some harnesses replace an unavailable model without failing. The profile says whether this one does. Where it says `yes` or `unknown`:

- `confidential` is dispatched only if every possible fallback is permitted for that level too; otherwise ask the user.
- For the other levels, compare the model that actually ran, where visible, with the one you chose, and report a difference. If the level did not permit it, stop and tell the user which material went there.

## Decompose

Split the task into subtasks, each with a checkable **done criterion**. Independent subtasks with disjoint areas (files, modules) run in parallel; overlapping ones run in sequence. Questions to the user, decisions and pure check commands (`git status`, lint, build) stay with you.

**Cut small**: one goal and a small set of files per subtask, so a subagent finishes far from its context limit.

**Cut waiting off from working**: when a check takes long whatever the model (a test suite of an hour), the worker uses a fast excerpt of it, and the full check runs once, in the background, after the results are integrated.

Give each subtask a class:

| Class | Work |
|---|---|
| `mechanical` | checkable without judgement: rename, format, search, read and summarize, test from a template, doc change with exact wording |
| `judgement` | several files with design choices, debugging with unknown cause, rule interpretation |
| `verify` | checking another agent's result |
| `sub-orchestrator` | cutting and dispatching a large part |

Architecture decisions and hard-to-reverse changes stay with you and the user.

### Sub-orchestrator

When a task splits into many subtasks, or steering the details would fill your context, hand the cutting to a sub-orchestrator. It cuts, dispatches workers, verifies, and returns one compact result: ledger summary, evidence, open points. Its handoff carries the absolute paths of the profile and of this file, the levels, and the instruction to follow the sections Limits, Decompose, Delegate, Verify, Escalate and Ledger. Where these say to ask the user, or a subtask reaches rung 3, it stops that subtask and returns the question to you. It returns the announcement line of every dispatch; relay them. Depth is you → sub-orchestrator → worker; workers do their work themselves.

## Delegate

Start each subtask on the model and effort the profile names for its class, or on the alternative it names for this level or kind of task.

Subagents start with fresh context: they know neither the session nor its decisions. Write one self-contained **handoff** per subtask, built from **context pointers**: name files, commits and issues rather than retelling them.

- goal, scope, and what is already ruled out
- the project rules that apply
- the confidentiality level
- the done criterion
- the exclusion zone (what they must leave alone)
- the stop rule: after three failed approaches to the same problem, stop and report; waiting on a command is no approach
- the report shape: result, changed files, evidence in a few lines, rough number of steps, failed approaches, and time spent waiting on commands

Announce every dispatch in one line, retries and escalations included:

`▶ Rename imports · provider/model#effort · internal`

Name what really runs. Where the harness does not let you set or see a value, write `unknown` for it.

Use the harness's exploration agent for read-only exploration and its general agent for changes. Launch independent subtasks together, so they run in parallel.

## Verify

Every worker's result is verified by a fresh agent, one call per part below, each returning a short verdict: pass or fail, up to 10 lines of evidence, touched files. Verdicts need no verification of their own.

- **Mechanical part** (diff scope, tests, lint, build, done criterion): the `verify` class.
- **Judgement part**, for `judgement` subtasks: a model ranked at least as high as the worker's, given goal and done criterion but not the worker's report.

**Delegate** reading diffs and logs. Read yourself as a reasoned exception: verdict and evidence contradict each other, the reading is tiny, or delegating would cost more. The exception ends where your own model is not permitted. Write the reason into the ledger.

Every fix, yours included, is checked by a fresh agent; a verification ends with a check, never with a fix.

## Escalate

Cheap models earn their place by getting most work right at a fraction of the price, so a miss or two is affordable. Repeated misses burn time, and time costs too. A result that misses the bar climbs this **ladder**:

1. Follow up with the same agent, naming what is wrong, or run again at higher effort within the model's range, as long as the profile's **runs** for this model last.
2. Move to the next stronger permitted model in the ranking, at the lowest effort of its range, with a fresh handoff naming what the previous run got wrong.
3. **Re-cut**: a fresh sub-orchestrator cuts the subtask anew from a compact brief (goal, failure kind, what failed). Once per subtask.
4. Put options with your recommendation to the user.

Every run that misses the bar counts, follow-ups included. A run lost to a timeout, an outage or a long command does not: repeat only the lost part. What went wrong picks the rung:

| Signal | Go to |
|---|---|
| Small defect (style, a missing file), or a miss not listed here | rung 1 while runs last, then rung 2 |
| Other subtasks wait on this one | rung 2 after one run |
| The same failure twice, or missing judgement (wrong assumptions, wrong goal) | rung 2 |
| **Churn**: many small steps, one approach after another, little progress | rung 2 |
| Context overflow | rung 3 |
| Four failed runs in total | rung 3 |
| Rung 2 is due, but no stronger model is permitted or the user declined it | rung 3 |

Judge churn by steps and failed approaches, never by the clock: a run that is long because a command takes long says nothing about the model.

Existing changes stay until their removal is authorized.

## Ledger

Keep one ledger row per subtask: class, level, model and effort, run count, known session or job handle, state, evidence and next action. Update it on dispatch, idle, completion and error, and act on the event: capture the result, climb the ladder, or report the blocker. Mark work `active` only when the harness confirms it; an idle agent's shell state is `unknown` unless the harness establishes otherwise. Follow background work through the harness's notifications.

User feedback steers the active task: update the relevant handoff and next action, then continue within the revised scope.

## Integrate and report

Integrate the verified results. Between delegations, report the state: lead with the outcome and anything the user must decide, and add detail only when it changes what they would do.

When a subtask hit **friction** (a workaround, a retry, a blocked step), ask what would have made it easier. If the answer is a change to the environment the agents work in (a lint rule, a faster test, better logs, a changed profile), offer it to the user and delegate it once they accept.

## Done

The work is done when every subtask is verified and integrated, everything kept in the main session is finished, and the user knows the results, the checks you ran and any deviations.
