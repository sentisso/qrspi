// Run: node scripts/steps.check.ts
import assert from "node:assert/strict"
import { existsSync, readdirSync } from "node:fs"
import { join } from "node:path"
import { completedSteps, lastStep, nextSteps, skillCommand, STEPS } from "../lib/steps.ts"
import { taskStatus } from "../lib/tasks.ts"

const S = "ENG-1-x"

// STEPS lists every step directory with a process.md.
const refs = join(import.meta.dirname, "..", "skills", "rpi", "references")
const dirs = readdirSync(refs).filter((d) => existsSync(join(refs, d, "process.md")))
assert.deepEqual([...STEPS].sort(), dirs.sort())

// Next steps mirror each final-answer template, keyed by the last completed step.
const outline = "## ✅ Phase 1: A\n## Phase 2: B\n## Phase 3: C\n"
const planned = [
	"01-research-questions-a.md",
	"02-research-a.md",
	"03-design-discussion-a.md",
	"04-structure-outline-a.md",
]
const next = (files: Array<string>, outline: string | null = null, plan: string | null = null) =>
	nextSteps(taskStatus(S, files, outline, plan)).map((s) => s.step)
const notes = (files: Array<string>) => nextSteps(taskStatus(S, files, null)).map((s) => s.note)

// Task start: new task, then the oneshot ticket (SKILL.md).
assert.deepEqual(next([]), ["create-research-questions"])
assert.deepEqual(next(["ticket.md"]), ["setup-worktree", "implement-direct"])
assert.deepEqual(notes(["ticket.md"]), [
	"set up an isolated worktree for the implementation.",
	"start building from the ticket in the current checkout.",
])

// Research and design.
assert.deepEqual(next(["01-research-questions-a.md"]), ["create-research"])
assert.deepEqual(next(["01-research-questions-a.md", "02-research-a.md"]), [
	"create-design-discussion",
	"create-prd",
])
assert.deepEqual(next(planned.slice(0, 3)), ["create-structure-outline"])
assert.deepEqual(next(["01-research-questions-a.md", "02-research-a.md", "03-prd-a.md"]), [
	"create-tech-design",
])
assert.deepEqual(
	next(["01-research-questions-a.md", "02-research-a.md", "03-prd-a.md", "04-tdd-a.md"]),
	["create-structure-outline"],
)

// Structure outline.
assert.deepEqual(next(planned), ["create-plan", "setup-worktree", "implement-outline"])
assert.deepEqual(notes(planned), [
	"write code-level changes for each phase before implementing.",
	"set up an isolated worktree for the implementation.",
	"start building from the outline in the current checkout.",
])

// Plan.
const withPlan = [...planned, "05-plan-a.md"]
assert.deepEqual(next(withPlan), ["setup-worktree", "implement-plan"])
assert.deepEqual(notes(withPlan)[1], "start building from the plan in the current checkout.")

// Implementation: resume until every phase is done, then describe the PR, then iterate on PR feedback.
assert.deepEqual(next(planned, outline), ["implement-outline"])
assert.deepEqual(next(planned, "## ✅ Phase 1: A\n"), ["describe-pr"])
assert.deepEqual(next(withPlan, null, "## Phase 1: A\n- [x] a\n## Phase 2: B\n- [ ] b\n"), [
	"implement-plan",
])
assert.deepEqual(next([...planned, "pr-description.md"], outline), ["iterate-implementation"])

// Order: every iterate step after every other step.
const firstIterate = STEPS.findIndex((s) => s.startsWith("iterate-"))
assert.ok(STEPS.slice(firstIterate).every((s) => s.startsWith("iterate-")))

// Last step: newest document, implementation once a phase is done, PR once described.
const last = (files: Array<string>, outline: string | null = null) =>
	lastStep(taskStatus(S, files, outline))
assert.equal(last([]), undefined)
assert.equal(last(["ticket.md"]), undefined)
assert.equal(last(["01-research-questions-a.md", "02-tdd-a.md"]), "create-tech-design")
assert.equal(last(planned, "## Phase 1: A\n"), "create-structure-outline")
assert.equal(last(planned, outline), "implement-outline")
assert.equal(
	lastStep(taskStatus(S, [...planned, "05-plan-a.md"], outline, "## Phase 1: A\n- [x] a\n")),
	"implement-plan",
)
assert.equal(last([...planned, "pr-description.md"], outline), "describe-pr")

// Completed steps: documents, a finished implementation, a described PR.
assert.deepEqual(
	completedSteps(taskStatus(S, ["01-research-questions-a.md", "02-tdd-a.md"], null)),
	["create-research-questions", "create-tech-design"],
)
assert.ok(!completedSteps(taskStatus(S, planned, outline)).includes("implement-outline"))
assert.deepEqual(
	completedSteps(taskStatus(S, [...planned, "pr-description.md"], outline)).slice(-2),
	["implement-outline", "describe-pr"],
)

// Commands: flow only on planned flows up to the structure outline.
assert.equal(
	skillCommand({ slug: S, step: "create-research", flow: "rpi", note: "" }),
	`/skill:rpi create-research ${S} flow: rpi`,
)
assert.equal(
	skillCommand({ slug: S, step: "implement-outline", flow: "rpi", note: " front-end only " }),
	`/skill:rpi implement-outline ${S} front-end only`,
)
assert.equal(
	skillCommand({ slug: S, step: "iterate-structure-outline", flow: "prd", note: "x" }),
	`/skill:rpi iterate-structure-outline ${S} flow: prd x`,
)
assert.equal(
	skillCommand({ slug: S, step: "create-research", flow: "oneshot", note: "" }),
	`/skill:rpi create-research ${S}`,
)
assert.equal(
	skillCommand({ slug: S, step: "create-research", note: "" }),
	`/skill:rpi create-research ${S}`,
)
assert.equal(
	skillCommand({ slug: S, step: "create-plan", flow: "rpi", note: "" }),
	`/skill:rpi create-plan ${S}`,
)
assert.equal(
	skillCommand({ slug: S, step: "create-prd", note: "" }),
	`/skill:rpi create-prd ${S} flow: prd`,
)
assert.equal(
	skillCommand({ slug: S, step: "create-design-discussion", note: "" }),
	`/skill:rpi create-design-discussion ${S} flow: rpi`,
)
assert.equal(skillCommand({ note: "add retry limits" }), "/skill:rpi add retry limits")

console.log("steps: ok")
