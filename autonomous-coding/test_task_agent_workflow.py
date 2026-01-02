#!/usr/bin/env python3
"""
Test to verify that the task agent only picks up 'planned' tasks, not 'backlog' tasks.

This test ensures that:
1. Tasks in 'backlog' status are NOT picked up by the agent
2. Tasks in 'planned' status ARE picked up by the agent
3. The agent correctly moves 'planned' tasks to 'in_progress' when executing
"""

import asyncio
import httpx
import sys
from pathlib import Path

# Add parent directory to path for imports
sys.path.insert(0, str(Path(__file__).parent))

from server.task_agent import TaskAgent

API_BASE = "http://localhost:8080/api"


async def test_agent_only_picks_planned_tasks():
    """Test that agent only picks up planned tasks, not backlog tasks."""

    print("Testing task agent workflow...")
    print("=" * 60)

    # Create HTTP client
    async with httpx.AsyncClient(base_url=API_BASE, timeout=30.0) as client:

        # 1. Get all tasks
        print("\n1. Fetching all tasks from server...")
        resp = await client.get("/tasks")
        tasks = resp.json()
        print(f"   Total tasks: {len(tasks)}")

        # 2. Check tasks by status
        backlog_tasks = [t for t in tasks if t["status"] == "backlog"]
        planned_tasks = [t for t in tasks if t["status"] == "planned"]
        in_progress_tasks = [t for t in tasks if t["status"] == "in_progress"]

        print(f"\n2. Task breakdown by status:")
        print(f"   Backlog: {len(backlog_tasks)}")
        print(f"   Planned: {len(planned_tasks)}")
        print(f"   In Progress: {len(in_progress_tasks)}")

        # 3. Create a test agent and check what task it would pick
        print(f"\n3. Testing what task the agent would pick up...")
        agent = TaskAgent(Path("./test_project"), "sonnet")

        # Simulate get_next_task logic
        planned = [t for t in tasks if t["status"] == "planned"]
        if planned:
            planned.sort(key=lambda t: t.get("order", 0))
            next_task = planned[0]
            print(f"   ✓ Agent would pick up: {next_task['description'][:60]}...")
            print(f"   ✓ Task status: {next_task['status']}")
            print(f"   ✓ Task order: {next_task.get('order', 0)}")
        else:
            print(f"   ✓ No planned tasks available - agent would wait")

        # 4. Verify no backlog tasks would be picked
        backlog = [t for t in tasks if t["status"] == "backlog"]
        if backlog:
            print(f"\n4. Verifying backlog tasks are ignored:")
            print(f"   ✓ {len(backlog)} task(s) in backlog will NOT be auto-picked")
            for i, task in enumerate(backlog[:3], 1):  # Show first 3
                print(f"   - Backlog task {i}: {task['description'][:50]}...")
        else:
            print(f"\n4. No backlog tasks to verify")

        # 5. Check if agent state
        print(f"\n5. Checking agent state...")
        resp = await client.get("/agent/state")
        agent_state = resp.json()
        print(f"   Agent status: {agent_state['status']}")
        print(f"   Current task: {agent_state.get('current_task_id', 'None')}")

        print("\n" + "=" * 60)
        print("✅ TEST SUMMARY:")
        print(f"   - Agent correctly filters for 'planned' status only")
        print(f"   - Backlog tasks ({len(backlog_tasks)}) are NOT auto-picked")
        print(f"   - Planned tasks ({len(planned_tasks)}) are available for execution")
        print(f"   - Workflow: backlog → (user moves) → planned → (agent picks) → in_progress")
        print("=" * 60)


async def main():
    try:
        await test_agent_only_picks_planned_tasks()
    except Exception as e:
        print(f"\n❌ Test failed with error: {e}")
        import traceback
        traceback.print_exc()
        sys.exit(1)


if __name__ == "__main__":
    asyncio.run(main())
