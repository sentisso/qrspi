# qrspi

HumanLayer's Research-Plan-Implement (RPI) Claude Code plugin, ported to run without the HumanLayer platform. One `/rpi` skill walks a task from research questions through research, design, an implementation outline, implementation and a pull request. Each phase writes a document to `.rpi/tasks/<task-slug>/` and runs in its own session.

## Installation

### Claude Code

Install from GitHub:

```text
/plugin marketplace add sentisso/qrspi
/plugin install riptide-rpi@humanlayer-riptide-rpi
```

Or load a local checkout for one session:

```bash
claude --plugin-dir /path/to/qrspi
```

### pi

Install it as a [pi](https://pi.dev) package. The subagents need the [pi-subagents](https://github.com/tintinweb/pi-subagents) extension, which only reads agents from installed packages, so `pi -e` won't load them.

Install from GitHub. Add `@<tag-or-commit>` to pin a version:

```bash
pi install git:github.com/sentisso/qrspi
```

Or install a local checkout:

```bash
pi install /path/to/qrspi
```

## Usage

Start a task with a description or a ticket link. The skill fetches linked tickets (Azure DevOps, Jira, GitHub, ...) for `ticket.md`, then asks which flow to use. It then writes the research questions, or for a small `oneshot` task it offers a worktree or implementation straight from the ticket:

```text
/rpi add retry limits to the webhook sender
```

Each phase ends with the command for the next one. Run it in a new session:

```text
/rpi create-research webhook-retry-limits flow: rpi
/rpi iterate-research webhook-retry-limits the queue lives in worker/, not api/
```

The flows, the next-step table and the document layout are in [workflow.md](skills/rpi/references/workflow.md).

In pi, `/rpi` with no arguments opens a picker: choose a task (newest first, or `+ New task`), then a step (the suggested next steps are listed first), then type an optional note. Type to filter a list by prefix; when nothing matches, Enter uses the typed text as is. Shift+Tab goes back a step. Enter on the note sends `/skill:rpi <step> <task> <note>`. `/rpi <args>` runs `/skill:rpi <args>` directly.

## Development

Run `pnpm install`, then `pnpm code:check` to run oxfmt and oxlint (with [@cloudflare/oxlint-config](https://github.com/cloudflare/oxlint-config)) on the TypeScript and JSON files. `pnpm code:fix` formats them and applies lint autofixes. Files in `skills/` and `agents/` come from upstream and are left unformatted.

## Re-porting

In case the upstream introduced new changes and you want to migrate them here: [DELTA.md](DELTA.md) lists every change from upstream and the commands that reapply them to a new upstream commit. Make sure to follow that.

The upstream humanlayer instructions are well-optimized and maintained by skilled engineers, who know what they're doing. The general approach for migrating is: copy-paste the upstream first, then make surgical and minimal changes in order to achieve a platform-agnostic version.

## Sources

| Source | Used for |
| --- | --- |
| [humanlayer/humanlayer](https://github.com/humanlayer/humanlayer), `apps/riptide-rpi-claude-plugin/` | Phase processes, templates and scripts |
| [humanlayer/humanlayer](https://github.com/humanlayer/humanlayer), `apps/riptide-daemon/src/agents/claudecode/` | Subagents in `agents/` |
| [humanlayer/skills](https://github.com/humanlayer/skills) | Design of the `/rpi` orchestrator skill |
| [Skills and workflows reference](https://docs.humanlayer.com/reference/skills-workflows) | Upstream behavior of each phase and flow |
