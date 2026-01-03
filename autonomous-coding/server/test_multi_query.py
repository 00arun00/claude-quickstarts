#!/usr/bin/env python3
"""
Test: SDK Multi-Query Support
=============================

Verifies that ClaudeSDKClient supports multiple query() calls
within the same async context, simulating phase-by-phase execution.

This is a CRITICAL test for the WorkflowExecutor architecture.
If this fails, we need fresh client per phase (changes context model).

Usage:
    cd server
    uv run test_multi_query.py
"""

import asyncio
import sys
from pathlib import Path

# Add parent directory to path for imports
sys.path.insert(0, str(Path(__file__).parent.parent))

from client import create_client

# Simulate workflow phase prompts (like agent_prompt from YAML)
PHASE_1_PROMPT = """
[PHASE: planning]

You are in the PLANNING phase. Analyze this simple task:
"Create a hello world function"

Output a brief plan (2-3 bullet points). Keep it very short.
End with: "PHASE 1 COMPLETE"
"""

PHASE_2_PROMPT = """
[PHASE: execute]

You are now in the EXECUTE phase. The planning phase determined we need a hello world function.

Based on the planning context above, describe what you would implement.
Keep it very brief (1-2 sentences).
End with: "PHASE 2 COMPLETE"
"""

PHASE_3_PROMPT = """
[PHASE: verify]

You are in the VERIFY phase. Confirm the work is complete.

Just respond with: "Verification complete. PHASE 3 COMPLETE"
"""


async def collect_response(client) -> str:
    """Collect full response from streaming."""
    full_response = []
    message_count = 0
    tool_count = 0

    async for msg in client.receive_response():
        message_count += 1
        msg_type = type(msg).__name__

        if msg_type == "AssistantMessage" and hasattr(msg, "content"):
            for block in msg.content:
                block_type = type(block).__name__
                if block_type == "TextBlock" and hasattr(block, "text"):
                    full_response.append(block.text)
                elif block_type == "ToolUseBlock":
                    tool_count += 1

    print(f"    Messages: {message_count}, Tools: {tool_count}")
    return "\n".join(full_response)


async def test_multi_query():
    """Test multiple query() calls on same client."""

    print("=" * 60)
    print("SDK Multi-Query Test")
    print("=" * 60)
    print()

    # Create test project directory
    test_dir = Path("/tmp/test_multi_query_project")
    test_dir.mkdir(parents=True, exist_ok=True)

    # Create a simple file for context
    (test_dir / "README.md").write_text("# Test Project\nThis is a test.")

    print(f"Project dir: {test_dir}")
    print()

    # Create client ONCE
    client = create_client(test_dir, "haiku")  # Use haiku for speed

    results = {}

    try:
        async with client:
            # ========== PHASE 1 ==========
            print("-" * 40)
            print("PHASE 1: Planning")
            print("-" * 40)
            print(f"Sending query...")

            await client.query(PHASE_1_PROMPT)
            response_1 = await collect_response(client)

            print(f"Response preview: {response_1[:100]}...")
            results["phase_1"] = "PHASE 1 COMPLETE" in response_1
            print(f"Phase 1 complete marker found: {results['phase_1']}")
            print()

            # ========== PHASE 2 ==========
            print("-" * 40)
            print("PHASE 2: Execute (CRITICAL - second query)")
            print("-" * 40)
            print(f"Sending query...")

            await client.query(PHASE_2_PROMPT)
            response_2 = await collect_response(client)

            print(f"Response preview: {response_2[:100]}...")
            results["phase_2"] = "PHASE 2 COMPLETE" in response_2
            print(f"Phase 2 complete marker found: {results['phase_2']}")
            print()

            # ========== PHASE 3 ==========
            print("-" * 40)
            print("PHASE 3: Verify (third query)")
            print("-" * 40)
            print(f"Sending query...")

            await client.query(PHASE_3_PROMPT)
            response_3 = await collect_response(client)

            print(f"Response preview: {response_3[:100]}...")
            results["phase_3"] = "PHASE 3 COMPLETE" in response_3
            print(f"Phase 3 complete marker found: {results['phase_3']}")
            print()

    except Exception as e:
        print(f"\n❌ ERROR: {type(e).__name__}: {e}")
        print("\nThis suggests multi-query is NOT supported.")
        print("Fallback: Need fresh client per phase.")
        return False

    # ========== RESULTS ==========
    print("=" * 60)
    print("RESULTS")
    print("=" * 60)

    all_passed = all(results.values())

    for phase, passed in results.items():
        status = "✅ PASS" if passed else "❌ FAIL"
        print(f"  {phase}: {status}")

    print()
    if all_passed:
        print("✅ SUCCESS: Multi-query on same client WORKS!")
        print("   → WorkflowExecutor can use single client across phases")
        print("   → Context naturally flows via conversation history")
    else:
        print("⚠️  PARTIAL: Some phases didn't complete as expected")
        print("   → Check if responses contain expected markers")

    return all_passed


async def test_context_preservation():
    """Test that context from phase 1 is visible in phase 2."""

    print()
    print("=" * 60)
    print("Context Preservation Test")
    print("=" * 60)
    print()

    test_dir = Path("/tmp/test_context_project")
    test_dir.mkdir(parents=True, exist_ok=True)

    client = create_client(test_dir, "haiku")

    SECRET_WORD = "XYLOPHONE_BANANA_42"

    phase_1 = f"""
[PHASE: setup]
Remember this secret word for later: {SECRET_WORD}
Acknowledge by saying "Secret stored."
"""

    phase_2 = """
[PHASE: recall]
What was the secret word I told you in the previous phase?
Reply with just the secret word, nothing else.
"""

    try:
        async with client:
            # Phase 1: Store secret
            print("Phase 1: Storing secret word...")
            await client.query(phase_1)
            response_1 = await collect_response(client)
            print(f"Response: {response_1[:100]}")
            print()

            # Phase 2: Recall secret
            print("Phase 2: Recalling secret word...")
            await client.query(phase_2)
            response_2 = await collect_response(client)
            print(f"Response: {response_2}")

            # Check if secret was preserved
            if SECRET_WORD in response_2:
                print()
                print("✅ SUCCESS: Context IS preserved across queries!")
                print("   → Phase 2 can see Phase 1 conversation history")
                return True
            else:
                print()
                print("⚠️  Context may not be fully preserved")
                print(f"   Expected '{SECRET_WORD}' in response")
                return False

    except Exception as e:
        print(f"\n❌ ERROR: {e}")
        return False


async def main():
    print("\n" + "=" * 60)
    print("WORKFLOW EXECUTOR ARCHITECTURE VALIDATION")
    print("=" * 60 + "\n")

    # Test 1: Multi-query works
    multi_query_ok = await test_multi_query()

    # Test 2: Context preserved
    context_ok = await test_context_preservation()

    # Summary
    print("\n" + "=" * 60)
    print("FINAL SUMMARY")
    print("=" * 60)
    print(f"  Multi-query support:    {'✅ YES' if multi_query_ok else '❌ NO'}")
    print(f"  Context preservation:   {'✅ YES' if context_ok else '❌ NO'}")
    print()

    if multi_query_ok and context_ok:
        print("🎉 ARCHITECTURE VALIDATED")
        print("   Single client + multiple queries + context flow = WORKS")
        print("   Proceed with WorkflowExecutor implementation!")
    else:
        print("⚠️  ARCHITECTURE NEEDS ADJUSTMENT")
        print("   May need fresh client per phase with explicit context passing")


if __name__ == "__main__":
    asyncio.run(main())
