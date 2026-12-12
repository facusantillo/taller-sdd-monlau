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
   - Once the person approves the proposal (running `/openspec-apply-change` on it is the approval), replace the change's sub-issue body with a summary of `proposal.md` (problem, scope, out of scope, endpoints) through the GitHub MCP server. If the change was split or merged, update the sub-issues as `/create-slices` describes.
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
- Never `git push`, not even when asked: commit, then ask the person to push (a hook blocks it). No destructive git operations unless asked.
- A tool warning that says it ignores something (a rule, a config entry, a file) is a finding: tell the person at once, do not carry on as if it worked.
- A new job in `.github/workflows/ci.yml` is also added, with its exact name, to the required checks of the `main` ruleset on GitHub. Say so to the person: it is a GitHub setting, outside the repository.

## Commands

Run everything from the repository root. Do not invent commands that are not listed here.

- `npm run check`: harness tests, skills in sync, pinned dependencies, layer rules, failures with prevention, OpenSpec validation, and that OpenSpec reads every rule and guidance entry of `config.yaml` (the same checks CI runs).
- `node scripts/sdd_gate.mjs main`: the PR gate, locally. It compares commits, not the index: run it after the archive commit, never with the archive only staged.
- Product (code under `src/backend` and `src/frontend`, one npm workspace each):
  - `npm run dev`: the normal way to start development (`scripts/dev.mjs`). It brings the database up and waits for its healthcheck, generates the Prisma client, applies pending migrations (`migrate deploy`, never creates one), warns if the installation is pending (never runs it), then runs the API and the interface with hot reload, prefixed `[api]`/`[web]`. One Ctrl+C stops both. It fails clearly without `.env`, without Docker or on a failed migration.
  - `npm run db:generate`: generate the Prisma client. Run it after `npm ci` and after every schema change; the build and the tests need it.
  - `npm test`: unit, endpoint, process and component tests (no database).
  - `npm run test:integration`: tests against PostgreSQL; need `DATABASE_URL`. Each run migrates and uses its own schema `it_<timestamp>` and drops it, never touching the data of `DATABASE_URL`.
  - `npm run demo`: migrates, wipes the local database (`scripts/demo-seed.mts --reset`), loads the invented demo dataset of `docs/demo/README.md` and starts `npm run dev`. Run it only when the person asks for it (for example, through `INSTALAR_CON_IA.md`): it deletes their data. `node scripts/demo-seed.mts --dry-run` checks and prints the dataset without a database.
  - `npm run setup`: the installation. Creates the two first managers (temporary password) and the start month from the `SETUP_*` variables of the root `.env` (see `.env.example`); refuses if any account exists. `npm run setup -- --check` only says whether it is done (exit 0 done, 3 pending). The person runs the real installation: agents never write `.env`.
  - `npm run typecheck`, `npm run build`, `npm start` (production: the API serves the built interface).
  - `npm run e2e:db -- up`: a throwaway database and role in the local PostgreSQL container, migrated and installed with two managers whose temporary passwords are random (printed, and kept in the ignored `.e2e/state.json`). `npm run e2e:db -- run <script>` runs an npm script against it (`dev`, `start`, `setup -- --check`); `npm run e2e:db -- down` drops it. Use it for `[MANUAL]` tasks that need accounts; it never reads `.env`.
  - `npm run stop`: stops the servers of this repository still listening on 3000 and 5173, with their whole process tree, and checks the ports are free; it never touches a server of another folder. Run it after stopping any server you started in the background (`npm run dev`, `npm start`, `npm run e2e:db -- run …`): on Windows, stopping the task leaves `tsx` and Vite listening.
  - `npm run dev:api` and `npm run dev:web`: backend or frontend alone in development, when the database is already up.
  - `npm run db:up` (PostgreSQL with docker-compose), `npm run db:migrate` (apply migrations), `npm run db:migrate:dev -- --name <name>` (create a migration; never edit one by hand).
  - The database and `npm start` read the root `.env`, which the person creates from `.env.example`. Agents never read or write it.
- OpenSpec is a pinned dev dependency: always run it as `npx --no-install openspec …`, also when a skill writes `openspec …`. A global `openspec` may be another version and fail in odd ways.
- Change status: `npx --no-install openspec list`, `npx --no-install openspec status --change <name>`, `npx --no-install openspec show <name>`.
- Validate artifacts: `npx --no-install openspec validate --all`.
- Code index: `npm run graph:init` builds it once; `npm run graph -- explore "<question>"` queries it. When the `codegraph_explore` MCP tool is available, use it for structural questions (how X works, who calls Y, what breaks if Z changes) before grepping or reading files. Never run codegraph through `npx` or a global install.
- Browser: the `playwright` MCP server (`scripts/playwright-mcp.mjs`, a visible Edge with an in-memory profile) is for checking the interface of the running app during apply and verify, such as the `[MANUAL]` interface tasks. Open only `localhost`, `127.0.0.1` or `[::1]`, never external sites or `file://`, and never use `browser_run_code_unsafe`; a hook blocks all of these. Snapshots show what is typed in password fields: never reuse a credential you see in the browser. Tests that need accounts use the invented ones of `npm run e2e:db`. Screenshots and other files go only to `.playwright-mcp/` (the server's output folder, ignored by git); any other path is refused. Never run it through `npx` or a global install.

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
