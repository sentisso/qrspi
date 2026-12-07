import {
	completedSteps,
	lastStep,
	nextSteps,
	STEP_DESCRIPTIONS,
	STEPS,
	stepFlow,
} from "../../lib/steps.ts"
import { isKind } from "../../lib/tasks.ts"
import type { Kind, Task } from "../../lib/tasks.ts"

/** Step list sections, in display order. */
export const SECTIONS = ["suggested next", "workflow", "iterate", "other flow"] as const

export type Section = (typeof SECTIONS)[number]

/** A selectable step row; `value` is what search matches against, `hint` explains the step. */
export type StepItem = {
	value: string
	section: Section
	done: boolean
	hint: string
	/** Why a `suggested next` step is suggested. */
	reason?: string
	file?: string
}

/**
 * All steps for a task, grouped by `SECTIONS`: its next steps, the workflow steps, the `iterate-*` steps, then the
 * steps of the flow the task did not take (PRD and TDD in an `rpi` task, design discussion in a `prd` task).
 */
export function stepItems(task: Task): Array<StepItem> {
	const suggested = nextSteps(task).map((s) => s.step)
	const completed = completedSteps(task)
	const section = (step: string): Section => {
		if (suggested.includes(step)) {
			return "suggested next"
		}
		const flow = stepFlow(step)
		if (flow && task.flow && task.flow !== "oneshot" && flow !== task.flow) {
			return "other flow"
		}
		return step.startsWith("iterate-") ? "iterate" : "workflow"
	}
	const items = STEPS.map((value) => {
		const match = value.match(/^(create|iterate)-(.+)$/)
		return {
			value,
			section: section(value),
			done: completed.includes(value),
			hint: STEP_DESCRIPTIONS.get(value) ?? "",
			reason: suggested.includes(value) ? nextReason(task) : undefined,
			file: match && isKind(match[2]) ? task.docs[match[2]] : undefined,
		}
	})
	const rank = (item: StepItem) =>
		item.section === "suggested next"
			? suggested.indexOf(item.value)
			: 100 + SECTIONS.indexOf(item.section)
	return items.sort((a, b) => rank(a) - rank(b))
}

/** Why the task's next steps are suggested: the step they follow, or the state of an unstarted or unfinished task. */
export function nextReason(task: Task): string {
	const { done, total } = task.impl
	if (done > 0 && done < total && !task.prDescribed) {
		return `resume, ${done}/${total} phases done`
	}
	const last = lastStep(task)
	if (last) {
		return `after ${last}`
	}
	return task.files.length > 0 ? "the task has only a ticket" : "the task has no documents yet"
}

/** Items whose `value` contains `query`, case-insensitive. */
export function filterMatch<T extends { value: string }>(items: Array<T>, query: string): Array<T> {
	const q = query.toLowerCase()
	return items.filter((item) => item.value.toLowerCase().includes(q))
}

/** Row label per document kind, in workflow order. */
const KIND_LABELS: Array<[Kind, string]> = [
	["research-questions", "research questions"],
	["research", "research"],
	["design-discussion", "design discussion"],
	["prd", "PRD"],
	["tech-design", "TDD"],
	["structure-outline", "outline"],
	["plan", "plan"],
]

/**
 * Label and value rows for an expanded task: its documents in workflow order, the implementation progress on the
 * document being implemented (the plan when there is one), the PR description, then any other files. The ticket is
 * left out; the picker shows its title instead.
 */
export function taskDetails(task: Task): Array<[string, string]> {
	const { done, total } = task.impl
	const implementing = task.docs.plan ? "plan" : "structure-outline"
	const rows: Array<[string, string]> = KIND_LABELS.flatMap(([kind, label]) => {
		const file = task.docs[kind]
		if (!file) {
			return []
		}
		const progress = kind === implementing && total > 0 ? ` · ${done}/${total} phases done` : ""
		return [[label, file + progress]]
	})
	if (task.prDescribed) {
		rows.push(["PR", "pr-description.md"])
	}
	const known = new Set([
		...Object.values(task.docs),
		"ticket.md",
		"task.md",
		"pr-description.md",
	])
	const other = task.files.filter((f) => !known.has(f)).sort()
	if (other.length > 0) {
		rows.push(["other", other.join(", ")])
	}
	return rows
}

/** Task row detail: last step (with implementation progress while it runs), time since the last edit, and flow. */
export function taskSummary(task: Task, now = Date.now()): string {
	const step = lastStep(task) ?? "not started"
	const progress =
		step.startsWith("implement-") && task.impl.total > 0
			? ` ${task.impl.done}/${task.impl.total}`
			: ""
	return [step + progress, timeAgo(task.mtime, now), task.flow ?? "flow not chosen"].join(" · ")
}

/** Coarse relative time: `just now`, `5m ago`, `3h ago`, `2d ago`, `6w ago`. */
export function timeAgo(ms: number, now = Date.now()): string {
	const minutes = Math.floor((now - ms) / 60_000)

	if (minutes < 1) {
		return "just now"
	}
	if (minutes < 60) {
		return `${minutes}m ago`
	}
	if (minutes < 60 * 24) {
		return `${Math.floor(minutes / 60)}h ago`
	}
	if (minutes < 60 * 24 * 14) {
		return `${Math.floor(minutes / 60 / 24)}d ago`
	}

	return `${Math.floor(minutes / 60 / 24 / 7)}w ago`
}
