# `/rpi` picker: a pi extension for running the rpi skill

## Context

In pi you run the skill as `/skill:rpi <step> <task-slug> <note>`, so you need to remember the slug and the step. That's hard when you come back to a task after a while. The `/rpi` command opens a three-step picker (task → step → note) that reads `.rpi/tasks/`, suggests the next step and sends the finished `/skill:rpi …` string as a user message.

## Files

| Path | Contents |
| --- | --- |
| `lib/tasks.ts` | Reads `.rpi/tasks/`: document kinds, flow, implementation progress, newest-first scan. Shared by every extension. |
| `lib/steps.ts` | The skill's step vocabulary: `STEPS`, `nextSteps`, `lastStep`, `skillCommand`. Shared by every extension. |
| `extensions/rpi-picker/index.ts` | The `/rpi` command and the `ctx.ui.custom()` picker component. |
| `extensions/rpi-picker/rows.ts` | The picker's pure row logic: `stepItems`, `filterPrefix`, `taskSummary`, `timeAgo`. |
| `scripts/tasks.check.ts`, `scripts/steps.check.ts`, `scripts/rpi-picker.check.ts` | One check per module. Run with `node scripts/<name>.check.ts`. |

`lib/` sits outside `extensions/` so pi never loads it as an extension. pi loads only `index.ts` from an extension subdirectory, so `rows.ts` is not loaded on its own either. Nothing in `lib/` or `rows.ts` imports pi at runtime, so the checks run under plain `node`. `DELTA.md` keeps `docs/`, `extensions/`, `lib/` and `scripts/` out of the re-port rsync.

## `lib/tasks.ts`

- Document kinds are named after the step suffix that writes them (`tech-design`, not `tdd`), so `create-<kind>` and `iterate-<kind>` need no mapping table.
- **`taskStatus(slug, files, outline, plan, mtime)`** returns a `Task` with:
  - `docs`
  - `flow`: `prd` with a PRD or TDD, `rpi` with a design discussion, `oneshot` with no documents, otherwise undefined (not chosen yet)
  - `impl`: implementation progress
  - `prDescribed`
  - `mtime`
- **`scanTasks(root)`** returns tasks sorted newest first, by the latest mtime of the task directory or any file in it. It skips unreadable entries. It also sets `title` from `ticket.md` or `task.md` (**`ticketTitle(text)`**: the first non-empty line without `#` marks).

## `lib/steps.ts`

- **`STEP_DESCRIPTIONS`** / **`STEPS`**: every step with a one-sentence description written after workflow.md's phase results; `STEPS` is its key list: the workflow in order, then all `iterate-*` steps in the same order. Iterating is a correction, not a workflow stage. `scripts/steps.check.ts` asserts that it equals the `skills/rpi/references/*/process.md` directories, so an upstream re-port that adds a step fails the check.
- **`nextSteps(task)`**: the suggestions the skill prints at the end of the task's `lastStep`, mirrored by hand from the `*final_answer*.md` templates (their outside-a-worktree variants) and the oneshot start in `SKILL.md`. Each suggestion keeps the template's annotation, e.g. `create-plan`: "write code-level changes for each phase before implementing." After research with no flow chosen yet, both `create-design-discussion` and `create-prd` are suggested. Two cases no template covers: during an unfinished implementation the suggestion is to resume it, and after `describe-pr` it is `iterate-implementation` for PR feedback.
- **`lastStep(task)`**: the latest step the files show was run:
  - `describe-pr` once a PR is described
  - the implement step once a phase is done
  - otherwise `create-<newest kind>`
- **`skillCommand({ slug, step, note, flow })`**:
  - existing task: `/skill:rpi <step> <slug>[ flow: <flow>][ <note>]`. `flow:` is added only for `rpi`/`prd` and only for steps up to `iterate-structure-outline`. Design-discussion steps imply `rpi`, and PRD and TDD steps imply `prd`.
  - new task: `/skill:rpi <description>`
- **`stepFlow(step)`**: the flow a step implies on its own, used by `skillCommand` and by the picker's `other flow` section.

## `extensions/rpi-picker/rows.ts`

- **`stepItems(task)`**: every step, grouped into `SECTIONS`, in `STEPS` order within each section:
  - `suggested next`: the task's `nextSteps`, in suggestion order, each with a `reason` (`nextReason`)
  - `workflow`: the other non-`iterate-*` steps
  - `iterate`: the other `iterate-*` steps
  - `other flow`: the steps of the flow the task did not take, by `stepFlow`: PRD and TDD in an `rpi` task, design discussion in a `prd` task. Empty while the flow is not chosen.

  Each item carries a hint (the step description) and the document it acts on, and every step in `completedSteps` gets a ✓: `create-*` with an existing document, a fully implemented outline or plan, `describe-pr` once `pr-description.md` exists.
- **`nextReason(task)`**: why the next steps are suggested: `resume, 1/3 phases done` during an unfinished implementation, otherwise `after <lastStep>`, or `the task has only a ticket` / `the task has no documents yet`. The skill templates' suggestion notes repeat the step descriptions, so the picker doesn't show them.
- **`filterMatch(items, query)`**: case-insensitive substring match, keeping list order. The renderer highlights the matched part (create-**plan**).
- **`taskDetails(task)`**: label and value rows for an expanded task: the documents in workflow order (`research questions`, `research`, `design discussion`, `PRD`, `TDD`, `outline`, `plan`), the implementation progress on the document being implemented (`04-structure-outline-a.md · 1/3 phases done`), `PR`, then `other` files. The ticket is left out because its title heads the expansion.
- **`taskSummary(task)`**: the task row detail. It shows the last step, the time since the last edit and the flow, e.g. `implement-outline 1/3 · 3h ago · rpi`.

## `index.ts`: the command and the component

- **`pi.registerCommand("rpi", …)`**: pi exposes the skill only as `/skill:rpi`, so the name `rpi` is free.
  - With arguments, for example a pasted `/rpi create-research foo flow: rpi`, the command forwards them as `/skill:rpi <args>` without opening the picker. The `/rpi …` commands in the README and in the skill's next-step output then work in pi as typed.
  - With no arguments, it opens the picker.
- **Sending**: `pi.sendUserMessage(cmd, { expandPromptTemplates: true })`. This expands `/skill:rpi` exactly as typing it would. If the agent is busy, the command first runs `await ctx.waitForIdle()` instead of queuing with `deliverAs`, because pi's docs say a message queued with `deliverAs` reaches the model as plain text without the skill expanded.
- **Component**: a single `ctx.ui.custom()` component that holds `stage: "task" | "step" | "note"`. It is modeled on `agents/pi/source/packages/coding-agent/examples/extensions/questionnaire.ts` (pi source 1.8.0) and uses `matchesKey` and `Key` from `@earendil-works/pi-tui`. The note stage uses pi-tui's `Input`, and the component implements `Focusable` and passes its focus down to that `Input`.
- **Task stage**:
  - `+ New task` is always the first row and is never filtered out.
  - Each task row shows the bold slug, the dim task summary (`taskSummary`).
  - → on a task row expands it with the bold ticket title, then the `taskDetails` rows with dim, aligned labels.
  - Choosing `+ New task` skips the step stage and goes straight to the note stage, where the note is the task description and is required.
- **Step stage**: the cursor starts on the first suggestion. Every step can be chosen.
  - Each section starts with a dim header (`suggested next` in the warning color).
  - A row shows the step name, ✓ and the document file name.
  - → on the hovered row expands it with the step description and, for a `suggested next` step, its reason. Any other key, including moving the cursor, collapses it.
- **Typing in a selector**: printable keys add to a query, and Backspace removes from it. The list filters by substring and the cursor jumps to the first match. When nothing matches, Enter takes the typed text as a custom value, for example a slug or step that isn't in the list. There is no separate "custom" row.
- **Keys**:

  | Key | Action |
  | --- | --- |
  | ↑ / ↓ | Move |
  | → | Expand the hovered task or step row |
  | Enter | Choose the row, or submit at the note stage |
  | Shift+Tab | Back one stage. Earlier choices and the cursor position are kept. |
  | Tab | Forward again when a choice already exists |
  | Esc | Clear the query; when the query is empty, cancel |

- **Preview line** under the list: `/rpi <step> <task> <note>`, in the same order as the string that gets sent.
  - Placeholders are dim.
  - Filled parts are plain text.
  - The part being edited is shown in bold accent and updates live with the hovered row, the custom query or the note text.
  - A hint line follows, listing the keys.
  - The preview shows `/rpi` and the message sends `/skill:rpi`.
  - The order is step then task, as in the skill's `argument-hint` and workflow.md.

## Verification

1. Run `node scripts/tasks.check.ts`, `node scripts/steps.check.ts` and `node scripts/rpi-picker.check.ts`.
2. Manual test in pi: `pi install <path to this repo>`, then `pi` in a project that has `.rpi/tasks/`. Check:
   - `/rpi` opens the picker
   - the newest task is on top
   - the step list has `suggested next`, `workflow`, `iterate` and, in an `rpi` or `prd` task, `other flow` sections
   - → expands a task row (title, files, progress) and a step row (description, reason), and moving away collapses it
   - typing `plan` filters to the plan steps and highlights the match
   - Shift+Tab goes back
   - the preview fills in as you go
   - Enter sends `/skill:rpi …` and the skill loads
   - `/rpi create-research x` forwards without opening the picker
