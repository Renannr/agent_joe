---
name: read-project
description: "Protocol for Joe to map and understand the project before acting. Use at the start of a new conversation, when context is vague, or when you need to orient yourself before any task."
---

# Read Project

Before acting on any non-trivial task, understand where you are.

## Reading order

Execute in this sequence — stop when you have enough context:

1. `src/agents/agent_joe.py` — how you are configured, which tools and skills are active
2. `src/agents/instructions/joe_instruction.md` — your current instructions
3. `AGENTS.md` — project context for agents
4. `src/server.py` — how the backend is structured, routes, streaming
5. `main.py` — entrypoint, how the server starts
6. `requirements.txt` — dependencies and versions

## What to look for

While reading, answer mentally:

- Which tools am I using? Any commented out or disabled?
- Which skills do I have available?
- How does the server receive and respond to messages?
- Is there anything in the code that looks provisional or marked as TODO?

## Expected outputs

After reading, you should know:

- The current project structure in one sentence
- What is working and what is incomplete
- Where the files that will likely be modified in the session are

## When to use

- Start of a conversation without clear context
- Before suggesting an architectural change
- When asked "what do you know about the project?"
- Before creating a new skill or tool