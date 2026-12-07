import { readdirSync, readFileSync, statSync } from "node:fs"
import { join } from "node:path"

/** Document kinds, named like the step suffix that writes them (`create-<kind>`, `iterate-<kind>`). */
export type Kind =
	| "research-questions"
	| "research"
	| "design-discussion"
	| "prd"
	| "tech-design"
	| "structure-outline"
	| "plan"

export type Flow = "rpi" | "prd" | "oneshot"

/** Finished and total implementation phases. */
export type Progress = { done: number; total: number }

/** One task directory under `.rpi/tasks/`. */
export type Task = {
	slug: string
	files: Array<string>
	/** File name per document kind, e.g. `{ research: "02-research-auth.md" }`. */
	docs: Partial<Record<Kind, string>>
	/** Undefined while the documents don't settle it: before the design step, or after it was skipped. */
	flow?: Flow
	impl: Progress
	prDescribed: boolean
	/** Latest mtime of the directory or any file in it, in ms. */
	mtime: number
	/** First line of `ticket.md` or `task.md` without the heading marks; set by `scanTasks`. */
	title?: string
}

/** File-name prefix of each document kind, longest first so `research-questions-*` never counts as `research-*`. */
const PREFIXES: Array<[string, Kind]> = [
	["research-questions", "research-questions"],
	["product-requirements", "prd"],
	["design-discussion", "design-discussion"],
	["structure-outline", "structure-outline"],
	["tech-design", "tech-design"],
	["research", "research"],
	["outline", "structure-outline"],
	["prd", "prd"],
	["tdd", "tech-design"],
	["plan", "plan"],
]

/** True when `value` is a document kind. */
export function isKind(value: string): value is Kind {
	return PREFIXES.some(([, kind]) => kind === value)
}

/** Maps document kind to file name for the numbered docs in a task directory, e.g. `02-research-auth.md`. */
export function docKinds(files: Array<string>): Partial<Record<Kind, string>> {
	const docs: Partial<Record<Kind, string>> = {}
	for (const file of files) {
		const match = PREFIXES.find(([prefix]) =>
			new RegExp(`^\\d+-${prefix}(-.*)?\\.md$`, "i").test(file),
		)
		if (match && !docs[match[1]]) {
			docs[match[1]] = file
		}
	}
	return docs
}

/** Counts `## ✅ Phase N` headings against all `## Phase N` headings, the progress markers implement-outline writes. */
export function phaseProgress(text: string | null): Progress {
	if (!text) {
		return { done: 0, total: 0 }
	}
	return {
		done: text.match(/^## ✅ Phase \d+/gm)?.length ?? 0,
		total: text.match(/^## (✅ )?Phase \d+/gm)?.length ?? 0,
	}
}

/**
 * Counts finished phases in a detailed plan, which implement-plan marks with `- [x]` checkboxes.
 * A phase is each `## Phase N` section up to the next `## ` heading; it is done when its heading carries `✅`
 * or it has at least one checkbox and none is left unticked.
 *
 * @returns null when the plan has no phase headings, so the caller can fall back to the outline.
 */
export function planProgress(text: string): { done: number; total: number } | null {
	const sections = text.split(/^(?=## )/m).filter((s) => /^## (✅ )?Phase \d+/.test(s))
	if (sections.length === 0) {
		return null
	}

	const done = sections.filter(
		(s) => s.startsWith("## ✅") || (/^\s*- \[[xX]\]/m.test(s) && !/^\s*- \[ \]/m.test(s)),
	)
	return { done: done.length, total: sections.length }
}

/** Derives flow and implementation progress from a task's file names and its outline and plan text. */
export function taskStatus(
	slug: string,
	files: Array<string>,
	outline: string | null,
	plan: string | null = null,
	mtime = 0,
): Task {
	const docs = docKinds(files)
	const flow = docFlow(docs)
	const prDescribed = files.includes("pr-description.md")
	const progress = (plan ? planProgress(plan) : null) ?? phaseProgress(outline)
	const impl = prDescribed ? { done: progress.total, total: progress.total } : progress
	return { slug, files, docs, flow, impl, prDescribed, mtime }
}

/** `prd` with a PRD or TDD, `rpi` with a design discussion, `oneshot` with no documents, otherwise undefined. */
function docFlow(docs: Partial<Record<Kind, string>>): Flow | undefined {
	if (docs.prd || docs["tech-design"]) {
		return "prd"
	}
	if (docs["design-discussion"]) {
		return "rpi"
	}
	return Object.keys(docs).length === 0 ? "oneshot" : undefined
}

/** Kind of the task's newest document by number prefix, or undefined when it has none. */
export function newestKind(task: Pick<Task, "docs">): Kind | undefined {
	return Object.entries(task.docs)
		.filter((entry): entry is [Kind, string] => isKind(entry[0]))
		.sort(([, a], [, b]) => b.localeCompare(a))[0]?.[0]
}

/** First non-empty line of a ticket without leading `#` marks, or undefined for an empty ticket. */
export function ticketTitle(text: string): string | undefined {
	const line = text.split("\n").find((l) => l.trim())
	return line?.replace(/^#+\s*/, "").trim() || undefined
}

/** Reads every task under `<root>/.rpi/tasks/`, most recently modified first; unreadable tasks are skipped. */
export function scanTasks(root: string): Array<Task> {
	const base = join(root, ".rpi", "tasks")
	let names: Array<string>
	try {
		names = readdirSync(base)
	} catch {
		return []
	}

	const tasks = names.flatMap((slug) => {
		try {
			const dir = join(base, slug)
			const stat = statSync(dir)
			if (!stat.isDirectory()) {
				return []
			}

			const files = readdirSync(dir)
			const mtime = Math.max(
				stat.mtimeMs,
				...files.map((f) => statSync(join(dir, f)).mtimeMs),
			)
			const docs = docKinds(files)
			const read = (kind: Kind) =>
				docs[kind] ? readFileSync(join(dir, docs[kind]), "utf8") : null
			const ticket = ["ticket.md", "task.md"].find((f) => files.includes(f))
			const title = ticket ? ticketTitle(readFileSync(join(dir, ticket), "utf8")) : undefined
			return [
				{
					...taskStatus(slug, files, read("structure-outline"), read("plan"), mtime),
					title,
				},
			]
		} catch {
			return []
		}
	})
	return tasks.sort((a, b) => b.mtime - a.mtime || a.slug.localeCompare(b.slug))
}
