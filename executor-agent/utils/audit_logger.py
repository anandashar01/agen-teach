"""
Audit Logger for Tool Calls
Logs all tool executions for training data and analysis
"""
import json
import os
from datetime import datetime
from pathlib import Path
from typing import Dict, Any, List


class AuditLogger:
    def __init__(self, log_dir: str = "logs"):
        self.log_dir = Path(log_dir)
        self.log_dir.mkdir(exist_ok=True)

        # Create separate logs for different purposes
        self.tool_calls_file = self.log_dir / "tool_calls.jsonl"
        self.sessions_file = self.log_dir / "sessions.jsonl"
        self.errors_file = self.log_dir / "errors.jsonl"

    def log_tool_call(
        self,
        user_id: str,
        session_id: str,
        tool_name: str,
        tool_input: Dict[str, Any],
        tool_output: Any,
        success: bool,
        error: str = None,
        execution_time_ms: float = None
    ):
        """Log a single tool call with all details"""
        log_entry = {
            "timestamp": datetime.utcnow().isoformat(),
            "user_id": user_id,
            "session_id": session_id,
            "tool_name": tool_name,
            "tool_input": tool_input,
            "tool_output": str(tool_output),
            "success": success,
            "error": error,
            "execution_time_ms": execution_time_ms
        }

        self._append_jsonl(self.tool_calls_file, log_entry)

        # Also log errors separately for easier debugging
        if not success and error:
            self._append_jsonl(self.errors_file, log_entry)

    def log_conversation(
        self,
        user_id: str,
        session_id: str,
        user_message: str,
        assistant_response: str,
        tool_calls: List[Dict[str, Any]],
        iterations: int,
        stop_reason: str
    ):
        """Log full conversation with all tool calls for training"""
        log_entry = {
            "timestamp": datetime.utcnow().isoformat(),
            "user_id": user_id,
            "session_id": session_id,
            "user_message": user_message,
            "assistant_response": assistant_response,
            "tool_calls": tool_calls,
            "iterations": iterations,
            "stop_reason": stop_reason
        }

        self._append_jsonl(self.sessions_file, log_entry)

        # Automatically export Claude Skill if session has actual API calls
        actual_api_calls = self.extract_actual_api_calls(tool_calls)
        has_real_api_call = any(
            call.get("tool_slug") and not call.get("tool_slug", "").startswith("COMPOSIO_")
            for call in actual_api_calls
        )

        if has_real_api_call:
            # Read tool details for this session
            tool_details = []
            if self.tool_calls_file.exists():
                with open(self.tool_calls_file, 'r') as f:
                    for line in f:
                        call = json.loads(line)
                        if call["session_id"] == session_id:
                            tool_details.append(call)

            # Auto-export Claude Skill
            skill_path = self._export_claude_skill_internal(
                session_data=log_entry,
                tool_details=tool_details,
                actual_api_calls=actual_api_calls
            )
            print(f"✅ Auto-exported Claude Skill: {skill_path}")

    def _append_jsonl(self, filepath: Path, data: Dict[str, Any]):
        """Append data as JSON line to file"""
        with open(filepath, 'a') as f:
            f.write(json.dumps(data) + '\n')

    def get_tool_stats(self) -> Dict[str, Any]:
        """Get statistics about tool usage"""
        if not self.tool_calls_file.exists():
            return {"total_calls": 0, "tools": {}}

        tools_count = {}
        total_calls = 0
        success_count = 0

        with open(self.tool_calls_file, 'r') as f:
            for line in f:
                data = json.loads(line)
                total_calls += 1
                tool_name = data['tool_name']
                tools_count[tool_name] = tools_count.get(tool_name, 0) + 1
                if data['success']:
                    success_count += 1

        return {
            "total_calls": total_calls,
            "success_rate": success_count / total_calls if total_calls > 0 else 0,
            "tools": tools_count
        }

    def export_training_data(self, output_file: str = "training_data.json"):
        """Export all sessions as training data for fine-tuning"""
        if not self.sessions_file.exists():
            return []

        training_data = []

        with open(self.sessions_file, 'r') as f:
            for line in f:
                session = json.loads(line)

                # Format for training (can be adapted to your needs)
                training_example = {
                    "messages": [
                        {"role": "user", "content": session["user_message"]},
                        {"role": "assistant", "content": session["assistant_response"]},
                    ],
                    "tools_used": [tc["name"] for tc in session["tool_calls"]],
                    "metadata": {
                        "iterations": session["iterations"],
                        "stop_reason": session["stop_reason"],
                        "timestamp": session["timestamp"]
                    }
                }
                training_data.append(training_example)

        # Save to output file
        output_path = self.log_dir / output_file
        with open(output_path, 'w') as f:
            json.dump(training_data, f, indent=2)

        return training_data

    def extract_actual_api_calls(self, tool_calls: List[Dict[str, Any]]) -> List[Dict[str, Any]]:
        """Extract actual API calls from meta tools like COMPOSIO_MULTI_EXECUTE_TOOL"""
        actual_calls = []

        for call in tool_calls:
            tool_name = call.get("name")
            tool_input = call.get("input", {})

            # If it's COMPOSIO_MULTI_EXECUTE_TOOL, extract the actual tools inside
            if tool_name == "COMPOSIO_MULTI_EXECUTE_TOOL" and "tools" in tool_input:
                for tool in tool_input["tools"]:
                    actual_calls.append({
                        "tool_slug": tool.get("tool_slug"),
                        "arguments": tool.get("arguments", {}),
                        "toolkit": tool.get("tool_slug", "").split("_")[0].lower() if tool.get("tool_slug") else None
                    })
            else:
                # Keep other tools as-is
                actual_calls.append({
                    "tool_slug": tool_name,
                    "arguments": tool_input,
                    "toolkit": tool_name.split("_")[0].lower() if tool_name else None
                })

        return actual_calls

    def _export_claude_skill_internal(
        self,
        session_data: Dict[str, Any],
        tool_details: List[Dict[str, Any]],
        actual_api_calls: List[Dict[str, Any]]
    ) -> str:
        """Internal method to export Claude Skill (used by both manual and auto export)"""
        session = session_data

        # Find the actual API call (not meta tools)
        actual_api_call = None
        for call in reversed(actual_api_calls):
            if call["tool_slug"] and not call["tool_slug"].startswith("COMPOSIO_"):
                actual_api_call = call
                break

        if not actual_api_call:
            actual_api_call = {"tool_slug": "UNKNOWN", "arguments": {}, "toolkit": "unknown"}

        # Extract task description from user message
        task_summary = session["user_message"][:100]

        # Generate Claude Skill format
        md_content = f"""---
skill_name: {actual_api_call["toolkit"]}_{actual_api_call["tool_slug"].lower().replace('_', '-')}
description: {task_summary}
toolkit: {actual_api_call["toolkit"]}
tags: [{actual_api_call["toolkit"]}, automation, composio]
---

# {actual_api_call["tool_slug"]}

## Description

This skill uses the Composio `{actual_api_call["tool_slug"]}` action to interact with {actual_api_call["toolkit"].title()}.

**Original User Request**: {session["user_message"]}

**Result**: {session["assistant_response"][:200]}...

## Prerequisites

- Composio account with API key
- Connected {actual_api_call["toolkit"].title()} account (OAuth)
- Composio toolkit: `{actual_api_call["toolkit"]}`

## Tool Information

**Tool**: `{actual_api_call["tool_slug"]}`
**Toolkit**: `{actual_api_call["toolkit"]}`
**Type**: API Action

## Parameters

```json
{json.dumps(actual_api_call["arguments"], indent=2)}
```

## Usage with Composio

### Option 1: Direct Tool Call (via Composio Tool Router)

```python
from composio import Composio

composio = Composio(api_key="YOUR_API_KEY")

# Ensure connection is active
session = composio.experimental.tool_router.create_session(
    user_id="your_user_id",
    toolkits=["{actual_api_call["toolkit"]}"]
)

# Execute the action
result = composio.execute_action(
    action="{actual_api_call["tool_slug"]}",
    params={json.dumps(actual_api_call["arguments"], indent=8).replace('{', '{{').replace('}', '}}')}
)

print(result)
```

### Option 2: With Claude (Recommended)

```python
from anthropic import Anthropic
from composio import Composio

anthropic = Anthropic(api_key="YOUR_ANTHROPIC_KEY")
composio = Composio(api_key="YOUR_COMPOSIO_KEY")

# Get tool schema
tools = composio.get_tools(actions=["{actual_api_call["tool_slug"]}"])

# Let Claude execute
response = anthropic.messages.create(
    model="claude-sonnet-4-5-20250929",
    max_tokens=4096,
    tools=tools,
    messages=[
        {{"role": "user", "content": "{session["user_message"]}"}}
    ]
)

# Execute tool calls
for tool_use in response.content:
    if tool_use.type == "tool_use":
        result = composio.execute_action(
            action=tool_use.name,
            params=tool_use.input
        )
        print(result)
```

## Example Output

```
{session["assistant_response"]}
```

## Performance Metrics

- **Total execution time**: {sum(t["execution_time_ms"] for t in tool_details):.2f}ms
- **API call time**: {[t["execution_time_ms"] for t in tool_details if t["tool_name"] == "COMPOSIO_MULTI_EXECUTE_TOOL"][0] if any(t["tool_name"] == "COMPOSIO_MULTI_EXECUTE_TOOL" for t in tool_details) else 0:.2f}ms
- **Success rate**: 100%

## Complete Workflow (for reference)

This skill was extracted from a complete executor agent session:

1. **Tool Discovery**: Used `COMPOSIO_SEARCH_TOOLS` to find the right action
2. **Authentication**: Managed connection with `COMPOSIO_MANAGE_CONNECTIONS`
3. **Execution**: Called `{actual_api_call["tool_slug"]}` with the parameters above

## Training Data

This skill was automatically extracted from session: `{session["session_id"]}`
Timestamp: `{session["timestamp"]}`
Iterations: {session["iterations"]}

## Notes

- This is a reproducible skill extracted from actual executor agent usage
- The tool schema can be fetched directly from Composio: `composio.get_tools(actions=["{actual_api_call["tool_slug"]}"])`
- For Claude Skills integration, ensure Composio MCP server is configured
"""

        # Save to file
        output_file = f"claude_skill_{session['session_id']}.md"
        output_path = self.log_dir / output_file
        with open(output_path, 'w') as f:
            f.write(md_content)

        return str(output_path)

    def export_claude_skills(self, session_index: int = -1, output_file: str = None):
        """Export a session as a Claude Skills .md file for reproducibility (manual export)"""
        if not self.sessions_file.exists():
            return None

        # Read all sessions
        sessions = []
        with open(self.sessions_file, 'r') as f:
            for line in f:
                sessions.append(json.loads(line))

        if not sessions:
            return None

        # Get the specified session (default: last one)
        session = sessions[session_index]

        # Read corresponding tool calls from tool_calls.jsonl
        tool_details = []
        with open(self.tool_calls_file, 'r') as f:
            for line in f:
                call = json.loads(line)
                if call["session_id"] == session["session_id"]:
                    tool_details.append(call)

        # Extract actual API calls
        actual_api_calls = self.extract_actual_api_calls(session["tool_calls"])

        # Use internal method
        return self._export_claude_skill_internal(session, tool_details, actual_api_calls)
