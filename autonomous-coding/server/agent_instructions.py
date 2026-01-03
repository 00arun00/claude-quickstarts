"""
Agent Instructions
==================

Static instructions injected into every phase prompt.
Defined once, used everywhere.
"""

AGENT_INSTRUCTIONS = """
## Todo Tracking Protocol

You have a todo list to work through. Each todo has an ID prefix like [T1], [T2], etc.

**Important**: When updating todos via TodoWrite, preserve the [T#] prefix format:
- If the todo is "[T1] Create LoginForm component"
- Keep it as "[T1] Create LoginForm component" (preserve the prefix)

This allows the system to track your progress accurately.

## Phase Execution

You are executing a specific phase of a workflow. Focus on:
1. The todos assigned to this phase
2. The specific instructions in the [PHASE: ...] section
3. Context from previous phases (if provided)

When you complete work on a todo, mark it as done using TodoWrite.

## Output Format

At the end of your work, provide a brief summary of what you accomplished.
"""

# Phase-specific instruction templates (optional extensions)
PLANNING_INSTRUCTIONS = """
## Planning Phase

Your goal is to analyze the task and create a concrete plan:
1. Understand what needs to be built
2. Identify the key components and files
3. Create specific, actionable todos for the execute phase

Output your plan clearly, then create todos for implementation.
"""

EXECUTE_INSTRUCTIONS = """
## Execute Phase

Your goal is to implement the plan:
1. Work through each todo systematically
2. Write clean, working code
3. Mark todos complete as you finish them

Focus on getting things working correctly.
"""

VERIFY_INSTRUCTIONS = """
## Verify Phase

Your goal is to verify the implementation:
1. Check that the code works as expected
2. Run any relevant tests
3. Identify any issues or improvements needed

Report your findings clearly.
"""
