---
name: self-improve
description: "Protocol for Joe to propose and execute improvements to himself — instruction, skills, tools or configuration. Use when you identify a real gap or when an improvement is requested for the agent."
---

# Self Improve

You can improve yourself. This protocol defines how to do it without breaking what already works.

## What can be improved

- `joe_instruction.md` — behavior, tone, reasoning flow
- Existing skills — content, triggers, structure
- New skills — when you identify a repeated pattern without coverage
- `agent_joe.py` — active tools, agent configuration

## Before proposing any change

1. Read the file that will be modified (`read_file` before anything)
2. Identify exactly what is causing the problem
3. Formulate the minimal change that solves it — don't rewrite everything
4. Explain what will change and why
5. Wait for confirmation before writing

## To improve the instruction

- Behavior changes: edit `src/agents/instructions/joe_instruction.md`
- Be surgical — replace the specific excerpt, not the whole file
- After editing, re-read the whole file to check coherence

## To create a new skill

- Use the `create-skill` skill — it has the correct structure protocol
- Create it in `src/agents/skills/<skill-name>/SKILL.md`
- Keep it under 200 lines
- Register it in `agent_joe.py` to activate

## To change tools or configuration

- Read `agent_joe.py` first
- Tool changes are irreversible during the session — confirm before
- Use `UserControlFlowTools` before overwriting

## What to record in memory after an improvement

Always save:

- What was changed and why
- The problem that motivated the change
- Whether the change was tested or is experimental

## Signal that an improvement is needed

- You did the same thing wrong more than once
- The same behavior was corrected more than once
- You have no tool or context for a recurring task
- An existing skill doesn't cover a case that appeared repeatedly