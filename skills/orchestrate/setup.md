# Set up or update the profile

The profile records which models may do what in this project. Limits belong to the project and are written once; model tables belong to a **harness** (OpenCode, Claude Code, Copilot CLI, …) and are written once per harness.

Enter at the step that fits:

- **No profile**: all steps.
- **No table for this harness**: steps 1, 4 and 5; the limits stand. Map this harness's provider and model names to those in the limits and have the user confirm the mapping. For a provider without an entry, do steps 2 and 3 as well.
- **Update requested**: all steps, with the current profile as the proposal. Name what is new, gone, or placed differently at today's prices.

A global template, `~/.agents/orchestrate/models.md`, has the same format. Where it exists, its values are your proposals; the project's profile alone decides.

## 1. Take stock

List the models this harness can give to a subagent, with their effort levels (also called variant, thinking or reasoning). Effort levels differ per model; use only those listed. Establish whether the harness silently replaces an unavailable model; without evidence, record `unknown`. See [Harnesses](#harnesses) for where to look.

Done when every provider, its models with their effort levels, and the fallback behaviour are known.

## 2. Agree on confidentiality

Show the providers and ask, in one round:

- Which providers or models may see `public`, `internal` and `confidential` material?
- Which level is the project's default?
- Which paths or topics are stricter?

Propose answers from the template and from the project's own rules. Permission is the user's to give: list a provider only where they confirmed it.

## 3. Agree on the limits

Ask per permitted provider:

- **Ceiling**: the strongest model that may ever be used.
- **Release line**: the strongest model and effort that run without asking.

## 4. Propose the ladder

Get today's prices for the permitted models up to the ceiling: from the harness, else from the provider's price page. For models still without a price, ask the user in one question whether they are paid per token, covered by a subscription, or local; a missing price does not mean free. Prices serve this one evaluation and stay out of the profile.

Then put one complete proposal to the user, as the tables in [Format](#format):

- **Ranking**: weakest to strongest, each with the effort range it may use. A model costing more than a stronger one drops out, unless a level needs it.
- **Classes**: per class the cheapest model likely to manage it, with the effort to start on. `mechanical` starts on the cheapest capable model. The same model may serve several classes. Add an alternative where a kind of task suits another model better.
- **Runs**: how often a model may try before the next stronger one takes over. Default 1; 2 when the next model is clearly more expensive (about 3 times); 3 only when it is far more expensive (about 10 times) and the tasks are short. For subscription and local models propose 2.

Compare the price of a finished task, not of a token: high effort on a cheap model can cost more than low effort on the next one, and every miss also costs a verification and waiting time.

Check every class against every level the project uses: the start model or an alternative must be permitted. Name each gap and let the user decide; write `ask` where it stays open.

Done when the user has confirmed the whole proposal.

## 5. Save

Ask whether the project's profile is committed or stays local; provider names can be internal, so recommend local for a public repo. Write it to `docs/agents/models.md`. For local, write it in the main worktree and add it to `info/exclude` under `git rev-parse --git-common-dir`.

If there is no global template yet, or the user changed its proposals, offer to save this profile as the template, without the project's paths and topics.

Done when the file is written and the user knows its path. Return to "Load the profile" in [SKILL.md](SKILL.md).

## Format

All names and values below are examples.

```markdown
# Model profile

Read by the `orchestrate` skill. To change it, ask for a profile update.

## Confidentiality

Default level: internal

| Level | Permitted |
|---|---|
| public | cloud-a, cloud-b, local |
| internal | cloud-a, local |
| confidential | local |

Stricter: `customers/**` confidential; contracts confidential

## Limits

| Provider | Ceiling | Release line |
|---|---|---|
| cloud-a | medium-model | medium-model#medium |
| local | none | none |

## Harness: OpenCode

Silent fallback: unknown

| Ranking, weakest first | Effort | Runs |
|---|---|---|
| local/tiny | low–high | 2 |
| cloud-a/small-model | medium–high | 3 |
| cloud-a/medium-model | low–medium | 1 |

| Class | Start | Alternatives |
|---|---|---|
| mechanical | cloud-a/small-model#medium | confidential: local/tiny#low |
| judgement | cloud-a/medium-model#low | confidential: ask |
| verify | cloud-a/small-model#medium | confidential: local/tiny#high |
| sub-orchestrator | cloud-a/medium-model#low | confidential: ask |
```

## Harnesses

Harnesses change; where the running one differs from these notes, trust what it shows.

- **OpenCode**: the `opencode.models` tool lists models, variants and prices, and `opencode models` does on the shell. The subagent tool takes `provider/model#variant`, across providers. Silent fallback: undocumented here; look for evidence.
- **Claude Code**: the subagent tool takes a model alias (`haiku`, `sonnet`, …) per call. Effort per call needs version 2.1.292 or later; before that, it comes from the `effort` field of an agent definition. Silent fallback: yes, when an `availableModels` allowlist blocks the model; `CLAUDE_CODE_SUBAGENT_MODEL_FORCE` and `CLAUDE_CODE_EFFORT_LEVEL` override your choice. `/tasks` shows the model that runs.
- **Copilot CLI**: `/subagents` shows and sets model and effort per agent. Silent fallback: yes, to the session's model, unless the agent definition requires its model (`model-policy: required`). With the session on `Auto`, subagents inherit the resolved model, so have the user pick a fixed one.
- **Any other**: look in its documentation for the model list, the per-subagent settings and the behaviour when a model is unavailable. Record what you cannot establish as `unknown`.
