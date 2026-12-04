import { completedSteps, lastStep, nextSteps, STEP_DESCRIPTIONS, STEPS } from "../../lib/steps.ts"
import { isKind } from "../../lib/tasks.ts"
import type { Task } from "../../lib/tasks.ts"

/** A selectable step row; `value` is what prefix search matches against, `hint` explains the step. */
export type StepItem = {
	value: string
	suggested: boolean
	done: boolean
	hint: string
	file?: string
}

/**
 * All steps for a task: its next steps first, then the rest in `STEPS` order, each tagged with the document it
 * acts on. The hint is the final-answer annotation for a suggestion that has one, otherwise the step description.
 */
export function stepItems(task: Task): Array<StepItem> {
	const next = nextSteps(task)
	const suggested = next.map((s) => s.step)
	const completed = completedSteps(task)
	return [...suggested, ...STEPS.filter((s) => !suggested.includes(s))].map((value) => {
		const match = value.match(/^(create|iterate)-(.+)$/)
		const file = match && isKind(match[2]) ? task.docs[match[2]] : undefined
		const hint = next.find((s) => s.step === value)?.note ?? STEP_DESCRIPTIONS.get(value) ?? ""
		return {
			value,
			suggested: suggested.includes(value),
			done: completed.includes(value),
			hint,
			file,
		}
	})
}

/** Items whose `value` starts with `query`, case-insensitive. */
export function filterPrefix<T extends { value: string }>(
	items: Array<T>,
	query: string,
): Array<T> {
	const q = query.toLowerCase()
	return items.filter((item) => item.value.toLowerCase().startsWith(q))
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
