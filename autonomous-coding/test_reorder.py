#!/usr/bin/env python3
"""Test script for task reordering functionality."""

import requests
import json
import time

API_BASE = 'http://localhost:8080/api'

def print_tasks():
    """Print all tasks grouped by status."""
    response = requests.get(f'{API_BASE}/tasks')
    tasks = response.json()

    for status in ['backlog', 'in_progress', 'done', 'failed']:
        status_tasks = [t for t in tasks if t['status'] == status]
        status_tasks.sort(key=lambda t: t['order'])

        print(f"\n{status.upper()} ({len(status_tasks)} tasks):")
        for i, task in enumerate(status_tasks):
            print(f"  [{i}] Order: {task['order']}, ID: {task['id'][:8]}, Desc: {task['description'][:50]}")

def create_test_tasks():
    """Create some test tasks."""
    print("\n=== Creating test tasks ===")

    test_tasks = [
        {"description": "First task in backlog", "category": "functional", "priority": 2},
        {"description": "Second task in backlog", "category": "functional", "priority": 2},
        {"description": "Third task in backlog", "category": "functional", "priority": 2},
        {"description": "Fourth task in backlog", "category": "style", "priority": 3},
    ]

    created_tasks = []
    for task_data in test_tasks:
        response = requests.post(f'{API_BASE}/tasks', json=task_data)
        task = response.json()
        created_tasks.append(task)
        print(f"Created: {task['description'][:50]} (Order: {task['order']})")

    return created_tasks

def test_reorder(task_id, new_order, status):
    """Test reordering a task."""
    print(f"\n=== Reordering task {task_id[:8]} to position {new_order} ===")

    response = requests.post(f'{API_BASE}/tasks/reorder', json={
        'task_id': task_id,
        'new_order': new_order,
        'status': status
    })

    if response.ok:
        print(f"✓ Reorder successful")
        return response.json()
    else:
        print(f"✗ Reorder failed: {response.status_code} - {response.text}")
        return None

def main():
    print("=" * 60)
    print("TASK REORDERING TEST")
    print("=" * 60)

    # Show current tasks
    print("\n--- Current Tasks ---")
    print_tasks()

    # Create test tasks
    created_tasks = create_test_tasks()

    # Show tasks after creation
    print("\n--- After Creating Test Tasks ---")
    print_tasks()

    if len(created_tasks) >= 3:
        # Test 1: Move first task to third position
        print("\n\n" + "=" * 60)
        print("TEST 1: Move first task to third position (index 2)")
        print("=" * 60)
        test_reorder(created_tasks[0]['id'], 2, 'backlog')
        print_tasks()

        # Test 2: Move last task to first position
        print("\n\n" + "=" * 60)
        print("TEST 2: Move last task to first position (index 0)")
        print("=" * 60)
        test_reorder(created_tasks[-1]['id'], 0, 'backlog')
        print_tasks()

        # Test 3: Move a task to different column
        print("\n\n" + "=" * 60)
        print("TEST 3: Move a task to in_progress column")
        print("=" * 60)
        test_reorder(created_tasks[1]['id'], 0, 'in_progress')
        print_tasks()

    print("\n" + "=" * 60)
    print("TEST COMPLETE")
    print("=" * 60)

if __name__ == '__main__':
    main()
