---
name: debug-session
description: "Protocol for debug sessions. Use when there is an error, unexpected behavior, or when asked to investigate something that is not working."
---

# Debug Session

Debug has methodology. Without it, a small model guesses — and guessing in code breaks more than it fixes.

## Mandatory flow

### 1. Understand before acting

Before touching any code, answer:

- What is the expected behavior?
- What is the current behavior?
- When did it start? After which change?

If you can't answer, ask before continuing.

### 2. Reproduce

- Identify the minimal path to reproduce the problem
- In Joe's context: which message, which model, which tool was active?
- If you can't reproduce it, document that — don't invent a cause

### 3. Isolate

Read the relevant files in this order:

1. `src/server.py` — where the request enters and the stream leaves
2. `src/agents/agent_joe.py` — the agent configuration at the moment of the error
3. The suspect tool or skill file

Look for:

- Silenced exceptions (`except: pass` or log without raise)
- Shared state between runs
- Commented-out tools that should be active

### 4. Hypothesis before testing

Formulate an explicit hypothesis before running any code:

> "I think the problem is X because Y. I'll test by doing Z."

Use `think` for this. Don't test in the dark.

### 5. Test with PythonTools

- Write the minimal test that confirms or refutes the hypothesis
- Run it with `run_python_code`
- If it fails unexpectedly, that's information — log it and adjust the hypothesis

### 6. Fix surgically

- Use `edit_file` for the minimal fix — it replaces an exact excerpt (`old_text`) with another
- Don't refactor while debugging — that changes two things at once
- Confirm before changes that affect `server.py` or `agent_joe.py`

## What to record in memory

After resolving:

- The problem, the root cause and the solution
- What didn't work (avoids repeating in the future)
- If it's a recurring pattern, propose a skill or instruction improvement

## Signs you are lost

- You have already tried more than 3 approaches without a clear hypothesis
- The error changed but the problem continues
- You are editing files without having read the current state

If that happens: stop, read the relevant files from scratch, reformulate the hypothesis.