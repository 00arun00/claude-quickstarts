# Autonomous Coding Agent Demo

A minimal harness demonstrating long-running autonomous coding with the Claude Agent SDK. This demo implements a two-agent pattern (initializer + coding agent) that can build complete applications over multiple sessions.

## Prerequisites

**Required:** Install the latest versions of both Claude Code and the Claude Agent SDK:

```bash
# Install Claude Code CLI (latest version required)
npm install -g @anthropic-ai/claude-code

# Install Python dependencies
pip install -r requirements.txt
```

Verify your installations:
```bash
claude --version  # Should be latest version
pip show claude-code-sdk  # Check SDK is installed
```

**API Key:** Set your Anthropic API key:
```bash
export ANTHROPIC_API_KEY='your-api-key-here'
```

## Quick Start

```bash
python autonomous_agent_demo.py --project-dir ./my_project
```

For testing with limited iterations:
```bash
python autonomous_agent_demo.py --project-dir ./my_project --max-iterations 3
```

## Important Timing Expectations

> **Warning: This demo takes a long time to run!**

- **First session (initialization):** The agent generates a `feature_list.json` with 200 test cases. This takes several minutes and may appear to hang - this is normal. The agent is writing out all the features.

- **Subsequent sessions:** Each coding iteration can take **5-15 minutes** depending on complexity.

- **Full app:** Building all 200 features typically requires **many hours** of total runtime across multiple sessions.

**Tip:** The 200 features parameter in the prompts is designed for comprehensive coverage. If you want faster demos, you can modify `prompts/initializer_prompt.md` to reduce the feature count (e.g., 20-50 features for a quicker demo).

## How It Works

### Two-Agent Pattern

1. **Initializer Agent (Session 1):** Reads `app_spec.txt`, creates `feature_list.json` with 200 test cases, sets up project structure, and initializes git.

2. **Coding Agent (Sessions 2+):** Picks up where the previous session left off, implements features one by one, and marks them as passing in `feature_list.json`.

### Session Management

- Each session runs with a fresh context window
- Progress is persisted via `feature_list.json` and git commits
- The agent auto-continues between sessions (3 second delay)
- Press `Ctrl+C` to pause; run the same command to resume

## Security Model

This demo uses a defense-in-depth security approach (see `security.py` and `client.py`):

1. **OS-level Sandbox:** Bash commands run in an isolated environment
2. **Filesystem Restrictions:** File operations restricted to the project directory only
3. **Bash Allowlist:** Only specific commands are permitted:
   - File inspection: `ls`, `cat`, `head`, `tail`, `wc`, `grep`
   - Node.js: `npm`, `node`
   - Version control: `git`
   - Process management: `ps`, `lsof`, `sleep`, `pkill` (dev processes only)

Commands not in the allowlist are blocked by the security hook.

## Project Structure

```
autonomous-coding/
├── autonomous_agent_demo.py  # Main entry point
├── agent.py                  # Agent session logic
├── client.py                 # Claude SDK client configuration
├── security.py               # Bash command allowlist and validation
├── progress.py               # Progress tracking utilities
├── prompts.py                # Prompt loading utilities
├── prompts/
│   ├── app_spec.txt          # Application specification
│   ├── initializer_prompt.md # First session prompt
│   └── coding_prompt.md      # Continuation session prompt
├── server/
│   ├── task_server.py        # Task management server with WebSocket
│   ├── task_agent.py         # Task execution agent
│   ├── models/               # Data models (Task, Todo, Workflow)
│   └── workflows/            # Workflow definitions (YAML)
├── ui/                       # React UI for task management
│   └── src/
│       ├── lib/api.ts        # API client and type definitions
│       ├── screens/          # UI screens (Execute, PlanReview)
│       └── stores/           # State management
├── requirements.txt          # Python dependencies
└── COMPUTED_STEPS_DOCUMENTATION.md  # New data model documentation
```

## Generated Project Structure

After running, your project directory will contain:

```
my_project/
├── feature_list.json         # Test cases (source of truth)
├── app_spec.txt              # Copied specification
├── init.sh                   # Environment setup script
├── claude-progress.txt       # Session progress notes
├── .claude_settings.json     # Security settings
└── [application files]       # Generated application code
```

## Running the Generated Application

After the agent completes (or pauses), you can run the generated application:

```bash
cd generations/my_project

# Run the setup script created by the agent
./init.sh

# Or manually (typical for Node.js apps):
npm install
npm run dev
```

The application will typically be available at `http://localhost:3000` or similar (check the agent's output or `init.sh` for the exact URL).

## Command Line Options

| Option | Description | Default |
|--------|-------------|---------|
| `--project-dir` | Directory for the project | `./autonomous_demo_project` |
| `--max-iterations` | Max agent iterations | Unlimited |
| `--model` | Claude model to use | `claude-sonnet-4-5-20250929` |

## Customization

### Changing the Application

Edit `prompts/app_spec.txt` to specify a different application to build.

### Adjusting Feature Count

Edit `prompts/initializer_prompt.md` and change the "200 features" requirement to a smaller number for faster demos.

### Modifying Allowed Commands

Edit `security.py` to add or remove commands from `ALLOWED_COMMANDS`.

## Troubleshooting

**"Appears to hang on first run"**
This is normal. The initializer agent is generating 200 detailed test cases, which takes significant time. Watch for `[Tool: ...]` output to confirm the agent is working.

**"Command blocked by security hook"**
The agent tried to run a command not in the allowlist. This is the security system working as intended. If needed, add the command to `ALLOWED_COMMANDS` in `security.py`.

**"API key not set"**
Ensure `ANTHROPIC_API_KEY` is exported in your shell environment.

## Task Data Model

### Computed Steps Architecture

The autonomous coding system uses a **computed steps model** where task steps are dynamically generated from todos:

- **Todos are the Source of Truth**: Each `Task` contains a `todos` array with granular action items
- **Steps are Computed**: The `steps` array is computed from `todos[].content` at runtime
- **Backward Compatible**: Existing UI code works without changes
- **Workflow Integration**: Todos can be associated with specific workflow phases

### Key Concepts

```typescript
interface Task {
  // Source of truth
  todos: Todo[]              // Granular tasks with status tracking

  // Computed field (read-only)
  steps: string[]            // Auto-computed from todos[].content

  // Workflow integration
  workflow_id?: string       // Assigned workflow
  current_phase_id?: string  // Current execution phase
  phase_status?: Record<string, PhaseStatus>
}

interface Todo {
  id: string
  content: string            // Becomes a "step"
  status: 'pending' | 'in_progress' | 'done' | 'skipped' | 'unknown'
  source_phase: string       // Which phase created this todo
  target_phase: string       // Which phase executes this todo
  created_at: string
  output?: string            // Result artifact
}
```

### Why This Change?

1. **Dynamic Updates**: Todos can be added during task execution
2. **Rich Tracking**: Each todo has status, timestamps, and outputs
3. **Workflow Support**: Todos bridge planning and execution phases
4. **Better Progress**: Granular status instead of single step index
5. **Backward Compatible**: UI continues to work with computed `steps`

**📖 For detailed documentation, see [COMPUTED_STEPS_DOCUMENTATION.md](./COMPUTED_STEPS_DOCUMENTATION.md)**

## API Documentation

The system provides comprehensive REST and WebSocket APIs:

- **[WORKFLOW_API.md](./WORKFLOW_API.md)** - Complete Workflow System API reference
  - Workflow management endpoints
  - Phase execution and control
  - Todo management
  - Task context and data models
  - WebSocket events for real-time updates

- **[WORKFLOW_API_SUMMARY.md](./WORKFLOW_API_SUMMARY.md)** - Quick reference guide
  - Common usage patterns
  - Available workflows (default, dev, bugfix)
  - Quick start examples
  - Best practices

## License

Internal Anthropic use.
