// Run: node scripts/rpi-picker.check.ts
import assert from "node:assert/strict"
import { filterPrefix, stepItems, taskSummary, timeAgo } from "../extensions/rpi-picker/rows.ts"
import type { StepItem } from "../extensions/rpi-picker/rows.ts"
import { STEPS } from "../lib/steps.ts"
import { taskStatus } from "../lib/tasks.ts"

const S = "ENG-1-x"
const planned = [
	"01-research-questions-a.md",
	"02-research-a.md",
	"03-design-discussion-a.md",
	"04-structure-outline-a.md",
]

// Step items: next steps first, then creates before iterates, no duplicates, document tags.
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
assert.ok(items.slice(0, 3).every((i) => i.suggested) && !items[3].suggested)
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

// Prefix filtering, case-insensitive.
assert.equal(filterPrefix(items, "ITER-").length, 0)
assert.deepEqual(
	filterPrefix(items, "Iterate-r").map((i) => i.value),
	["iterate-research-questions", "iterate-research"],
)
assert.equal(filterPrefix(items, "").length, items.length)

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
