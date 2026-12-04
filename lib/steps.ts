import { type Flow, newestKind, type Task } from "./tasks.ts"

/** What each `iterate-<kind>` step updates. */
const iterate = (doc: string) => `update the ${doc} with feedback, or finish it`

/**
 * Every `/rpi` step with a one-line description, after the phase results in `references/workflow.md`.
 * Ordered as the workflow, then the `iterate-*` steps in the same order, since iterating is a correction rather
 * than a workflow stage. `scripts/steps.check.ts` keeps the keys equal to `skills/rpi/references/<step>/`.
 */
export const STEP_DESCRIPTIONS: Record<string, string> = {
    "create-research-questions": "questions about current behavior, with exact source pointers",
    "create-research": "findings from live code and tests, without the ticket",
    "create-design-discussion": "current state, desired state, options and resolved choices",
    "create-prd": "product problem, success measure and approved solution",
    "create-tech-design": "system design, then program design",
    "create-structure-outline": "ordered vertical phases, each with a testable result and checks",
    "create-plan": "code-level changes for each outline phase",
    "setup-worktree": "isolated git worktree for the implementation",
    "configure-workspaces": "generate the .rpi/workspace.json worktree configuration",
    "implement-outline": "code, tests and a commit per outline phase",
    "implement-plan": "code, tests and a commit per plan phase",
    "implement-direct": "implement straight from the ticket",
    "describe-pr": "pull request with description and optional walkthrough",
    "ci-commit": "commit the changes made in this session",
    "review-artifact-comments": "work through review comments on a task document",
    "iterate-research-questions": iterate("research questions"),
    "iterate-research": iterate("research"),
    "iterate-design-discussion": iterate("design discussion"),
    "iterate-prd": iterate("PRD"),
    "iterate-tech-design": iterate("TDD"),
    "iterate-structure-outline": iterate("structure outline"),
    "iterate-plan": iterate("plan"),
    "iterate-implementation": "fix bugs or apply follow-up changes after implementation",
}

/** Every `/rpi` step, in `STEP_DESCRIPTIONS` order. */
export const STEPS = Object.keys(STEP_DESCRIPTIONS)

/** Steps that carry `flow: <flow>`: the research and design steps up to and including the structure outline. */
const FLOW_STEP = /^(create|iterate)-(research-questions|research|design-discussion|prd|tech-design|structure-outline)$/

/** A suggested next step; `note` is the annotation the skill's final answer gives it, when it gives one. */
export type Suggestion = { step: string; note?: string }

const WORKTREE: Suggestion = { step: "setup-worktree", note: "set up an isolated worktree for the implementation." }

/**
 * Next steps the skill suggests at the end of a task's last completed step, mirrored by hand from the
 * `references/<step>/references/*final_answer*.md` templates (their outside-a-worktree variants) and the oneshot
 * start in `SKILL.md`. An `iterate-*` step suggests the same as its `create-*` step.
 */
export function nextSteps(task: Task): Suggestion[] {
    const last = lastStep(task)
    const done = task.impl.total > 0 && task.impl.done === task.impl.total
    switch (last) {
        case undefined:
            if (task.files.length === 0) return [{ step: "create-research-questions" }]
            return [WORKTREE, { step: "implement-direct", note: "start building from the ticket in the current checkout." }]
        case "create-research-questions":
            return [{ step: "create-research" }]
        case "create-research":
            if (task.flow === "rpi") return [{ step: "create-design-discussion" }]
            if (task.flow === "prd") return [{ step: "create-prd" }]
            return [{ step: "create-design-discussion" }, { step: "create-prd" }]
        case "create-design-discussion":
        case "create-tech-design":
            return [{ step: "create-structure-outline" }]
        case "create-prd":
            return [{ step: "create-tech-design" }]
        case "create-structure-outline":
            return [
                { step: "create-plan", note: "write code-level changes for each phase before implementing." },
                WORKTREE,
                { step: "implement-outline", note: "start building from the outline in the current checkout." },
            ]
        case "create-plan":
            return [WORKTREE, { step: "implement-plan", note: "start building from the plan in the current checkout." }]
        case "implement-outline":
        case "implement-plan":
            return [{ step: done ? "describe-pr" : last }]
        case "describe-pr":
            // No template suggests anything after the PR; PR feedback goes through iterate-implementation.
            return [{ step: "iterate-implementation" }]
        default:
            return []
    }
}

/** The latest step the task's files show was run, or undefined when there is nothing beyond a ticket. */
export function lastStep(task: Task): string | undefined {
    if (task.prDescribed) return "describe-pr"
    if (task.impl.done > 0) return task.docs.plan ? "implement-plan" : "implement-outline"
    const newest = newestKind(task)
    return newest && `create-${newest}`
}

/** Steps the task's files show as finished: `create-<kind>` per document, a fully implemented outline or plan, `describe-pr`. */
export function completedSteps(task: Task): string[] {
    const steps = Object.keys(task.docs).map((kind) => `create-${kind}`)
    if (task.impl.total > 0 && task.impl.done === task.impl.total) steps.push(task.docs.plan ? "implement-plan" : "implement-outline")
    if (task.prDescribed) steps.push("describe-pr")
    return steps
}

/** Flow a step implies on its own: design discussion is `rpi`, PRD and TDD are `prd`. */
function stepFlow(step: string): Flow | undefined {
    if (/-design-discussion$/.test(step)) return "rpi"
    if (/-(prd|tech-design)$/.test(step)) return "prd"
}

/** The `/skill:rpi` message: `<step> <slug>[ flow: <flow>][ <note>]`, or just the description for a new task. */
export function skillCommand(choice: { slug?: string; step?: string; flow?: string; note: string }): string {
    const note = choice.note.trim()
    if (!choice.slug) return `/skill:rpi ${note}`
    const parts = [choice.step, choice.slug]
    const flow = choice.step && (stepFlow(choice.step) ?? choice.flow)
    if (choice.step && FLOW_STEP.test(choice.step) && (flow === "rpi" || flow === "prd")) parts.push(`flow: ${flow}`)
    if (note) parts.push(note)
    return `/skill:rpi ${parts.join(" ")}`
}
