# Write the Ticket

`ticket.md` is the task's source of requirements. Every later phase reads it instead of the upstream tracker, so it must hold the requirements themselves, not only links to them.

## Fetch Linked Tickets

Do this before asking for the flow, so the flow recommendation and the task slug can use the ticket's contents.

When the task description links or names an upstream ticket (an Azure DevOps work item, a Jira issue, a Linear issue, a GitHub or GitLab issue), fetch it. Find the tooling available for the tracker. Check the configured MCP servers and the CLIs on `PATH`. Examples: the Azure DevOps MCP server or `az boards`, the Atlassian MCP server or `acli` for Jira, `gh` for GitHub, `glab` for GitLab.

Collect the ticket's ID, title, URL, description, acceptance criteria and any comments that change the requirements. Then read the items the ticket points to that carry requirements for this task: a parent ticket or epic with shared instructions, linked tickets it depends on, attached specs or documents. Follow them only as far as they add requirements, and skip items or ticket contents that are merely related. Quality and relevance over quantity.

Don't look into the codebase here. That belongs to the research questions and research phases.

If a ticket can't be fetched (no tooling, signed out, no access), tell the user and ask them to sign in or paste its contents. Don't write a bare link in its place.

## Write the File

Write the user's task description verbatim under a heading with the task name. Add a section for each fetched ticket:

```markdown
# <Task name>

<Task description, verbatim>

## <Ticket ID>: <Ticket title>

Source: <ticket URL>

<Description and acceptance criteria as written in the ticket, converted to Markdown>

<Requirement changes from the comments>

## <Parent or linked ticket ID>: <Title> (<relation, e.g. parent>)

Source: <ticket URL>

<The parts that apply to this task>
```

Copy the ticket's own text as written. For comments and related items, keep only the parts that change or add requirements. Keep links to images and attachments you couldn't include.
