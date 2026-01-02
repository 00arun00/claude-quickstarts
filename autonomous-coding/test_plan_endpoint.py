#!/usr/bin/env python3
"""
Test script for the planning endpoint
"""
import requests
import json

API_BASE = "http://localhost:8080/api"

def test_plan_endpoint():
    """Test the /api/agent/plan endpoint"""

    # Test data
    test_prompt = "Add a user authentication system with login and signup forms"

    print(f"Testing planning endpoint with prompt: '{test_prompt}'")
    print("-" * 60)

    try:
        response = requests.post(
            f"{API_BASE}/agent/plan",
            json={
                "prompt": test_prompt,
                "category": "functional",
                "priority": 2
            },
            timeout=30
        )

        print(f"Status: {response.status_code}")

        if response.status_code == 200:
            data = response.json()
            print(f"\n✅ Success! Created {len(data['tasks'])} tasks:\n")

            for i, task in enumerate(data['tasks'], 1):
                print(f"{i}. {task['description']}")
                print(f"   Category: {task['category']}")
                print(f"   Priority: {task['priority']}")
                print(f"   Source: {task['source']}")
                if task.get('steps'):
                    print(f"   Steps:")
                    for step in task['steps']:
                        print(f"     - {step}")
                print()
        else:
            print(f"\n❌ Error: {response.text}")

    except requests.exceptions.ConnectionError:
        print("\n❌ Error: Cannot connect to server.")
        print("Make sure the server is running:")
        print("  cd server && uv run task_server.py")
    except Exception as e:
        print(f"\n❌ Error: {str(e)}")

if __name__ == "__main__":
    test_plan_endpoint()
