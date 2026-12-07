// Run: node scripts/rpi-picker.check.ts
import assert from "node:assert/strict"
import {
	filterMatch,
	nextReason,
	taskDetails,
	SECTIONS,
	stepItems,
	taskSummary,
	timeAgo,
} from "../extensions/rpi-picker/rows.ts"
import type { StepItem } from "../extensions/rpi-picker/rows.ts"
import { STEPS } from "../lib/steps.ts"
import { taskStatus, ticketTitle } from "../lib/tasks.ts"

const S = "ENG-1-x"
const planned = [
	"01-research-questions-a.md",
	"02-research-a.md",
	"03-design-discussion-a.md",
	"04-structure-outline-a.md",
]

// Step items: next, workflow, iterate, then the other flow's steps; no duplicates, document tags.
const items = stepItems(taskStatus(S, planned, null))
const row = (rows: Array<StepItem>, value: string) => {
	const found = rows.find((i) => i.value === value)
	assert.ok(found)
	return found
}
assert.equal(items.length, STEPS.length)
assert.deepEqual(
	items.slice(0, 4).map((i) => i.value),
	["create-plan", "setup-worktree", "implement-outline", "create-research-questions"],
)
assert.ok(
	items
		.slice(0, 3)
		.every(
			(i) => i.section === "suggested next" && i.reason === "after create-structure-outline",
		),
)
assert.deepEqual([items[3].section, items[3].reason], ["workflow", undefined])
const sections = items.map((i) => SECTIONS.indexOf(i.section))
assert.deepEqual(
	sections,
	[...sections].sort((a, b) => a - b),
)
assert.deepEqual(
	items.filter((i) => i.section === "other flow").map((i) => i.value),
	["create-prd", "create-tech-design", "iterate-prd", "iterate-tech-design"],
)
assert.equal(row(items, "iterate-implementation").section, "iterate")
assert.ok(
	!stepItems(taskStatus(S, ["01-research-questions-a.md"], null)).some(
		(i) => i.section === "other flow",
	),
)
assert.equal(
	items[0].hint,
	"Spell out the code-level changes for each outline phase before implementing.",
)
assert.match(items[3].hint, /^Write questions about the current behavior/)
assert.ok(items.every((i) => i.hint))
const outlineRow = row(items, "create-structure-outline")
assert.deepEqual([outlineRow.done, outlineRow.file], [true, "04-structure-outline-a.md"])
assert.equal(row(items, "iterate-structure-outline").done, false)
assert.equal(row(items, "create-tech-design").file, undefined)
assert.equal(
	row(stepItems(taskStatus(S, ["02-tdd-a.md"], null)), "iterate-tech-design").file,
	"02-tdd-a.md",
)

// Substring filtering, case-insensitive, in list order.
assert.equal(filterMatch(items, "ITER-").length, 0)
assert.deepEqual(
	filterMatch(items, "Iterate-r").map((i) => i.value),
	["iterate-research-questions", "iterate-research"],
)
assert.deepEqual(
	filterMatch(items, "plan").map((i) => i.value),
	["create-plan", "implement-plan", "iterate-plan"],
)
assert.equal(filterMatch(items, "").length, items.length)

// Next reason: the step suggestions follow, or the task's state.
assert.equal(nextReason(taskStatus(S, [], null)), "the task has no documents yet")
assert.equal(nextReason(taskStatus(S, ["ticket.md"], null)), "the task has only a ticket")
assert.equal(
	nextReason(taskStatus(S, planned, "## ✅ Phase 1: A\n## Phase 2: B\n")),
	"resume, 1/2 phases done",
)

// Task details: documents in workflow order, progress on the implemented document, PR, other files.
assert.deepEqual(
	taskDetails(
		taskStatus(
			S,
			["ticket.md", "notes.md", ...planned, "pr-description.md"],
			"## ✅ Phase 1: A\n## Phase 2: B\n",
		),
	),
	[
		["research questions", "01-research-questions-a.md"],
		["research", "02-research-a.md"],
		["design discussion", "03-design-discussion-a.md"],
		["outline", "04-structure-outline-a.md · 2/2 phases done"],
		["PR", "pr-description.md"],
		["other", "notes.md"],
	],
)
assert.deepEqual(taskDetails(taskStatus(S, ["ticket.md"], null)), [])

// Ticket title: first non-empty line without heading marks.
assert.equal(ticketTitle("\n# ENG-1: Fix login\n\nbody"), "ENG-1: Fix login")
assert.equal(ticketTitle("  \n"), undefined)

// Task summary: last step (with progress while implementing), time since the last edit, flow.
const min = 60_000
const at = (files: Array<string>, outline: string | null, ago: number) =>
	taskSummary(taskStatus(S, files, outline, null, 0), ago)
assert.equal(at(planned, null, 5 * min), "create-structure-outline · 5m ago · rpi")
assert.equal(
	at(planned, "## ✅ Phase 1: A\n## Phase 2: B\n## Phase 3: C\n", 3 * 60 * min),
	"implement-outline 1/3 · 3h ago · rpi",
)
assert.equal(
	at([...planned, "pr-description.md"], "## ✅ Phase 1: A\n", 2 * 24 * 60 * min),
	"describe-pr · 2d ago · rpi",
)
assert.equal(at(["ticket.md"], null, 0), "not started · just now · oneshot")
assert.equal(timeAgo(0, 30 * 24 * 60 * min), "4w ago")

console.log("rpi-picker: ok")
