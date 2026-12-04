// Run: node scripts/tasks.check.ts
import assert from "node:assert/strict"
import {
	chmodSync,
	mkdirSync,
	mkdtempSync,
	rmSync,
	symlinkSync,
	utimesSync,
	writeFileSync,
} from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { docKinds, phaseProgress, planProgress, scanTasks, taskStatus } from "../lib/tasks.ts"

const S = "ENG-1-x"

// Kind matching: research vs research-questions, aliases, case, no bare-prefix matches.
assert.deepEqual(docKinds(["01-research-questions-a.md", "02-research-a.md", "ticket.md"]), {
	"research-questions": "01-research-questions-a.md",
	research: "02-research-a.md",
})
assert.deepEqual(docKinds(["01-research-questions-a.md"]), {
	"research-questions": "01-research-questions-a.md",
})
assert.deepEqual(
	docKinds(["03-Product-Requirements-a.md", "04-tech-design.md", "05-OUTLINE-a.md"]),
	{
		prd: "03-Product-Requirements-a.md",
		"tech-design": "04-tech-design.md",
		"structure-outline": "05-OUTLINE-a.md",
	},
)
assert.deepEqual(docKinds(["04-tdd-a.md"]), { "tech-design": "04-tdd-a.md" })
assert.deepEqual(docKinds(["03-planning-notes.md", "02-researcher.md"]), {})

// Flow detection: only the design documents settle rpi vs prd.
const flow = (files: Array<string>) => taskStatus(S, files, null).flow
assert.equal(flow(["ticket.md"]), "oneshot")
assert.equal(flow(["01-research-questions-a.md", "02-research-a.md"]), undefined)
assert.equal(flow(["01-research-questions-a.md", "03-design-discussion-a.md"]), "rpi")
assert.equal(flow(["01-research-questions-a.md", "02-tdd-a.md"]), "prd")

// Outline progress.
const outline = "## ✅ Phase 1: A\n## Phase 2: B\n### Phase 3 not a phase\n## Phase 3: C\n"
assert.deepEqual(phaseProgress(outline), { done: 1, total: 3 })

const planned = [
	"01-research-questions-a.md",
	"02-research-a.md",
	"03-design-discussion-a.md",
	"04-structure-outline-a.md",
]
assert.deepEqual(taskStatus(S, planned, outline).impl, { done: 1, total: 3 })

// Plan progress from checkboxes.
const plan =
	"# Plan\n- [ ] intro box\n## Phase 1: A\n#### Automated\n- [x] a\n- [X] b\n---\n## Phase 2: B\n- [x] c\n- [ ] d\n## Phase 3: C\nno boxes\n## Notes\n- [ ] x\n"
assert.deepEqual(planProgress(plan), { done: 1, total: 3 })
assert.equal(planProgress("# no phases\n- [x] a\n"), null)
assert.deepEqual(taskStatus(S, [...planned, "05-plan-a.md"], outline, plan).impl, {
	done: 1,
	total: 3,
})
assert.deepEqual(taskStatus(S, [...planned, "05-plan-a.md"], outline, "# no phases\n").impl, {
	done: 1,
	total: 3,
})

// PR described: everything done, counter complete.
const described = taskStatus(S, [...planned, "pr-description.md"], outline)
assert.ok(described.prDescribed)
assert.deepEqual(described.impl, { done: 3, total: 3 })

// Scanning: newest first, bad entries are skipped, the rest still show.
const root = mkdtempSync(join(tmpdir(), "rpi-tasks-"))
const tasks = join(root, ".rpi", "tasks")
const mk = (slug: string, files: Array<string>, time: number) => {
	const dir = join(tasks, slug)
	mkdirSync(dir, { recursive: true })
	for (const f of files) {
		writeFileSync(join(dir, f), "")
		utimesSync(join(dir, f), time, time)
	}
	utimesSync(dir, time, time)
}
mk("a-old", ["01-research-questions-a.md"], 1000)
mk("b-new", ["01-prd-a.md"], 2000)
mk("c-mid", ["ticket.md"], 1500)
mkdirSync(join(tasks, "eisdir", "04-structure-outline-x.md"), { recursive: true })
symlinkSync(join(root, "missing"), join(tasks, "dangling"))
const isRoot = process.getuid?.() === 0
if (!isRoot) {
	mkdirSync(join(tasks, "locked"))
	chmodSync(join(tasks, "locked"), 0o000)
}

try {
	assert.deepEqual(
		scanTasks(root).map((t) => [t.slug, t.flow]),
		[
			["b-new", "prd"],
			["c-mid", "oneshot"],
			["a-old", undefined],
		],
	)
	assert.deepEqual(scanTasks(join(root, "nope")), [])
} finally {
	if (!isRoot) {
		chmodSync(join(tasks, "locked"), 0o755)
	}
	rmSync(root, { recursive: true, force: true })
}

console.log(`tasks: ok${isRoot ? " (chmod case skipped as root)" : ""}`)
