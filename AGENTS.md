# AGENTS.md

Instructions for any AI agent working in this repository. This is the **single source of instructions**; every other instruction file only points here. Keep it short: it is loaded on every request.

## What this repo is

Expense Tracker, an app for managing small team expenses, built with Spec-Driven Development. Project context, tech stack and architecture rules live in `openspec/config.yaml`. Do not repeat them here.

## Language

- Instructions for agents (this file, skills, `config.yaml` rules, hooks, scripts) are in English.
- Everything people read is written in **Spanish (Spain, neutral)**: PRDs, solution docs, slices, OpenSpec artifacts, `VALIDATION.md`, docs, commit messages. Code, identifiers, commands and paths stay in English.

## How we work

1. **Three levels of refinement come before any code**, per initiative, in `docs/initiatives/<initiative>/`:
   - `00-brief.md`: the problem, written by a person (input to the interview).
   - `01-prd.md` (`/create-prd`): the problem and its D-XX decisions.
   - `02-solution.md` (`/create-solution`): the solution, tracing D-XX to RF-XX.
   - `03-slices.md` (`/create-slices`): the vertical slices; each one is an issue.
2. **Each slice is delivered through one or more OpenSpec changes:** (explore) → propose → apply → verify → signed `VALIDATION.md` → archive → PR. Each change has a sub-issue under its slice's issue, its own branch and its own PR.
   - Explore only when the change has open questions that `02-solution.md` does not answer; otherwise start with propose.
   - Once the person approves the proposal, replace the change's sub-issue body with a summary of `proposal.md` (problem, scope, out of scope, endpoints) through the GitHub MCP server. If the change was split or merged, update the sub-issues as `/create-slices` describes.
   - The PR body says `Closes #<sub-issue>`. If it is the last open change of its slice, it also says `Closes #<slice issue>`, and its `VALIDATION.md` covers the slice gate.
   - When archiving, update the slice's row in the progress table of `03-slices.md`.
3. **Test-first:** RED → GREEN → REFACTOR, in vertical slices.

## Rules you never break

- No production code without an active OpenSpec change.
- **Never sign `VALIDATION.md` and never tick the `[MANUAL]` validation task.** That signature belongs to a person.
- Never modify archived changes (`openspec/changes/archive/`). A correction is a new change.
- If the spec or the design has a gap or a contradiction, stop and ask. Do not resolve it yourself.
- Never weaken a test, a check or the gate to make it pass.
- No secrets in the repo. Do not read or write `.env`.
- Do not add a dependency unless the change's `design.md` justifies it, and pin it to an exact version (never `^` or `~`).
- No `git push` or destructive git operations unless asked.

## Commands

There is no product code yet. Product commands are added in the bootstrap slice; do not invent commands that do not exist yet.

- `npm run check`: harness tests, skills in sync, pinned dependencies, failures with prevention, OpenSpec validation (the same checks CI runs).
- Change status: `openspec list`, `openspec status --change <name>`, `openspec show <name>`.
- Validate artifacts: `openspec validate --all`.
- Code index: `npm run graph:init` builds it once; `npm run graph -- explore "<question>"` queries it. When the `codegraph_explore` MCP tool is available, use it for structural questions (how X works, who calls Y, what breaks if Z changes) before grepping or reading files. Never run codegraph through `npx` or a global install.

## Where to look

| For | Look at |
|---|---|
| Context, stack, per-artifact rules | `openspec/config.yaml` |
| Architecture decisions | `docs/decisions/` (template: `docs/templates/ADR.md`) |
| Known failures and their prevention | `docs/failures/` (template: `docs/templates/FAILURE.md`) |
| Current system specs | `openspec/specs/` |
| Validation template | `docs/templates/VALIDATION.md` |
| What the PR gate enforces | `scripts/sdd_gate.mjs` |
| What CI runs | `.github/workflows/ci.yml` |
| Security controls and how to report | `SECURITY.md` |
