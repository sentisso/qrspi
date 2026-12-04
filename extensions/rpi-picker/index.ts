import { DynamicBorder, type ExtensionAPI, type Theme } from "@earendil-works/pi-coding-agent"
import { type Focusable, Input, Key, matchesKey, type TUI, truncateToWidth } from "@earendil-works/pi-tui"
import { skillCommand } from "../../lib/steps.ts"
import { scanTasks, type Task, taskStatus } from "../../lib/tasks.ts"
import { filterPrefix, type StepItem, stepItems, taskSummary } from "./rows.ts"

/** Rows shown at once; the list scrolls around the cursor. */
const MAX_ROWS = 12

const NEW_TASK = "+ New task"

type Stage = "task" | "step" | "note"

/** Three-stage picker (task, step, note) that resolves to a `/skill:rpi` message, or undefined when cancelled. */
class Picker implements Focusable {
    private stage: Stage = "task"
    private cursor = 0
    private task?: Task
    private isNew = false
    private step?: string
    private readonly query = new Input({ prompt: "" })
    private readonly note = new Input({ prompt: "" })
    private _focused = false

    private readonly tui: TUI
    private readonly theme: Theme
    private readonly tasks: Task[]
    private readonly done: (cmd: string | undefined) => void

    constructor(tui: TUI, theme: Theme, tasks: Task[], done: (cmd: string | undefined) => void) {
        this.tui = tui
        this.theme = theme
        this.tasks = tasks
        this.done = done
        this.cursor = this.firstMatch()
    }

    /** Cursor after the query changes: the first task (the new-task row when none match) or the first step. */
    private firstMatch(): number {
        return this.stage === "task" && this.rows().length > 1 ? 1 : 0
    }

    get focused() {
        return this._focused
    }

    set focused(value: boolean) {
        this._focused = value
        this.query.focused = value && this.stage !== "note"
        this.note.focused = value && this.stage === "note"
    }

    /** Rows of the current selector after prefix filtering; the task stage always keeps the new-task row first. */
    private rows(): { value: string; item?: Task | StepItem }[] {
        const q = this.query.getValue()
        if (this.stage === "task") {
            return [{ value: NEW_TASK }, ...filterPrefix(this.tasks.map((t) => ({ value: t.slug, item: t })), q)]
        }
        const items = stepItems(this.task!)
        return filterPrefix(items, q).map((s) => ({ value: s.value, item: s }))
    }

    /** True when the typed query matches nothing, so Enter takes it as a custom value. */
    private custom(): boolean {
        const matches = this.rows().filter((r) => r.item)
        return this.query.getValue().trim() !== "" && matches.length === 0
    }

    private go(stage: Stage) {
        this.stage = stage
        this.query.setValue("")
        this.focused = this._focused
        if (stage === "note") return
        const values = this.rows().map((r) => r.value)
        const chosen = stage === "task" ? (this.isNew ? NEW_TASK : this.task?.slug) : this.step
        this.cursor = chosen ? Math.max(0, values.indexOf(chosen)) : this.firstMatch()
    }

    private chooseTask(task: Task | undefined) {
        const changed = (task?.slug ?? NEW_TASK) !== (this.isNew ? NEW_TASK : this.task?.slug)
        this.isNew = !task
        if (changed) this.step = undefined
        if (!task) {
            this.task = undefined
            this.go("note")
        } else {
            this.task = task
            this.go("step")
        }
    }

    private submit() {
        const note = this.note.getValue()
        if (this.isNew && !note.trim()) return
        this.done(skillCommand({ slug: this.task?.slug, step: this.step, flow: this.task?.flow, note }))
    }

    private back() {
        if (this.stage === "step") this.go("task")
        else if (this.stage === "note") this.go(this.isNew ? "task" : "step")
    }

    private forward() {
        if (this.stage === "task" && (this.task || this.isNew)) this.go(this.isNew ? "note" : "step")
        else if (this.stage === "step" && this.step) this.go("note")
    }

    private enter() {
        if (this.stage === "note") return this.submit()
        const typed = this.query.getValue().trim()
        if (this.stage === "task") {
            if (this.custom()) return this.chooseTask(taskStatus(typed, [], null))
            const row = this.rows()[this.cursor]
            return this.chooseTask(row?.item as Task | undefined)
        }
        this.step = this.custom() ? typed : this.rows()[this.cursor]?.value
        if (this.step) this.go("note")
    }

    handleInput(data: string): void {
        const input = this.stage === "note" ? this.note : this.query
        if (matchesKey(data, Key.escape)) {
            if (!input.getValue()) return this.done(undefined)
            input.setValue("")
            if (this.stage !== "note") this.cursor = this.firstMatch()
        } else if (matchesKey(data, Key.shift("tab"))) this.back()
        else if (matchesKey(data, Key.tab)) this.forward()
        else if (matchesKey(data, Key.enter)) this.enter()
        else if (this.stage !== "note" && (matchesKey(data, Key.up) || matchesKey(data, Key.down))) {
            const n = this.rows().length
            this.cursor = (this.cursor + (matchesKey(data, Key.up) ? n - 1 : 1)) % n
        } else {
            const before = input.getValue()
            input.handleInput(data)
            if (this.stage !== "note" && input.getValue() !== before) this.cursor = this.firstMatch()
        }
        this.tui.requestRender()
    }

    /** The `/rpi <step> <task> <note>` preview; the part being edited is bold accent, empty parts show a dim placeholder. */
    private preview(): string {
        const t = this.theme
        const live = (stage: Stage, value: string | undefined, placeholder: string) => {
            const text = value || t.fg("dim", placeholder)
            return this.stage === stage ? t.bold(t.fg("accent", value || placeholder)) : text
        }
        const hovered = this.stage === "note" ? undefined : this.query.getValue() || this.rows()[this.cursor]?.value
        if (this.stage === "task" && hovered === NEW_TASK) return `/rpi ${t.bold(t.fg("accent", "<description>"))}`
        const slug = this.stage === "task" ? hovered : this.task?.slug
        const notePart = live("note", this.note.getValue(), this.isNew ? "<description>" : "<note>")
        if (this.isNew && this.stage !== "task") return `/rpi ${notePart}`
        const step = this.stage === "step" ? hovered : this.step
        return `/rpi ${live("step", step, "<step>")} ${live("task", slug, "<task>")} ${notePart}`
    }

    render(width: number): string[] {
        const t = this.theme
        const border = new DynamicBorder((s) => t.fg("border", s)).render(width)[0]
        const index = { task: 1, step: 2, note: 3 }[this.stage]
        const title = { task: "Task", step: "Step", note: this.isNew ? "Task description" : "Note (optional)" }[this.stage]
        const lines = [border, `${t.bold(t.fg("accent", "RPI"))} ${t.bold(title)} ${t.fg("dim", `${index}/3`)}`]
        const input = this.stage === "note" ? this.note : this.query
        lines.push(`${t.fg("accent", "› ")}${input.render(width - 2)[0] ?? ""}`)

        if (this.stage !== "note") {
            const rows = this.rows()
            const q = this.query.getValue().length
            const start = Math.max(0, Math.min(this.cursor - Math.floor(MAX_ROWS / 2), rows.length - MAX_ROWS))
            for (const [i, row] of rows.slice(start, start + MAX_ROWS).entries()) {
                const selected = start + i === this.cursor && !this.custom()
                const pointer = selected ? t.fg("accent", "❯ ") : "  "
                const name = row.item
                    ? t.bold(t.fg("accent", row.value.slice(0, q))) + row.value.slice(q)
                    : t.fg("accent", row.value)
                lines.push(pointer + (selected ? t.bold(name) : name) + this.detail(row.item))
            }
            if (this.custom()) lines.push(t.fg("dim", `  enter: use "${this.query.getValue().trim()}"`))
        }

        lines.push("", this.preview(), "")
        lines.push(t.fg("dim", "↑↓ move · type to filter · enter select · shift+tab back · tab forward · esc clear/cancel"))
        lines.push(border)
        return lines.map((line) => truncateToWidth(line, width))
    }

    /** Trailing row detail: the task's last step, last edit and flow, or a step's tags, hint and target document. */
    private detail(item: Task | StepItem | undefined): string {
        const t = this.theme
        if (!item) return ""
        if ("slug" in item) return `  ${t.fg("dim", taskSummary(item))}`
        const tags = [
            item.suggested ? t.fg("warning", "next") : "",
            item.done ? t.fg("success", "✓") : "",
            t.fg("dim", [item.hint, item.file].filter(Boolean).join(" · ")),
        ]
        return tags.some(Boolean) ? `  ${tags.filter(Boolean).join(" ")}` : ""
    }

    invalidate(): void {}
}

/** `/rpi` opens the picker; `/rpi <args>` runs `/skill:rpi <args>` directly. */
export default function rpiPicker(pi: ExtensionAPI) {
    pi.registerCommand("rpi", {
        description: "Pick an RPI task, step and note, then run the rpi skill. With arguments: /skill:rpi <args>",
        handler: async (args, ctx) => {
            let cmd: string | undefined = args.trim() ? `/skill:rpi ${args.trim()}` : undefined
            if (!cmd) {
                if (!ctx.hasUI) return ctx.ui.notify("/rpi without arguments needs the interactive UI", "error")
                const tasks = scanTasks(ctx.cwd)
                cmd = await ctx.ui.custom<string | undefined>(
                    (tui, theme, _keys, done) => new Picker(tui, theme, tasks, done),
                )
            }
            if (!cmd) return
            if (!ctx.isIdle()) await ctx.waitForIdle()
            pi.sendUserMessage(cmd, { expandPromptTemplates: true })
        },
    })
}
