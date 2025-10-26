"""
Meta Tools for Tool Router
The 6 tools that Composio Tool Router exposes via MCP
"""

META_TOOLS = [
    {
        "name": "COMPOSIO_SEARCH_TOOLS",
        "description": "Discovers tools across 500+ integrated apps based on task description. Returns toolkits and tools with slugs, descriptions, input schemas, connection status, and related tools. Call this first in any workflow to find relevant tools.",
        "input_schema": {
            "type": "object",
            "properties": {
                "query": {
                    "type": "string",
                    "description": "Natural language description of the task you want to perform"
                },
                "limit": {
                    "type": "number",
                    "description": "Maximum number of tools to return (default: 10)"
                }
            },
            "required": ["query"]
        }
    },
    {
        "name": "COMPOSIO_CREATE_PLAN",
        "description": "Generates step-by-step execution plans for any workflow. Outputs structured plans with workflow steps, complexity assessment, decision trees for conditional logic, failure handling strategies, and output format specifications. Use after COMPOSIO_SEARCH_TOOLS for complex multi-step tasks.",
        "input_schema": {
            "type": "object",
            "properties": {
                "task": {
                    "type": "string",
                    "description": "Description of the complex task that needs planning"
                },
                "tools": {
                    "type": "array",
                    "description": "List of available tool names from COMPOSIO_SEARCH_TOOLS",
                    "items": {"type": "string"}
                }
            },
            "required": ["task"]
        }
    },
    {
        "name": "COMPOSIO_MANAGE_CONNECTIONS",
        "description": "Creates and manages connections to external apps. Supports OAuth (default and custom), API keys, bearer tokens, and basic auth. Returns OAuth redirect URLs when needed and handles connection refresh. Use when COMPOSIO_SEARCH_TOOLS shows no active connection.",
        "input_schema": {
            "type": "object",
            "properties": {
                "app_name": {
                    "type": "string",
                    "description": "The name of the app to connect (e.g., 'slack', 'gmail', 'notion')"
                },
                "action": {
                    "type": "string",
                    "description": "Action to perform: 'initiate' to start connection, 'check' to verify status",
                    "enum": ["initiate", "check"]
                }
            },
            "required": ["app_name", "action"]
        }
    },
    {
        "name": "COMPOSIO_MULTI_EXECUTE_TOOL",
        "description": "Executes up to 20 tools in parallel across different apps. Primary execution tool for running discovered tools. Returns structured outputs with automatic error handling and retry logic.",
        "input_schema": {
            "type": "object",
            "properties": {
                "tool_calls": {
                    "type": "array",
                    "description": "Array of tool executions to perform",
                    "items": {
                        "type": "object",
                        "properties": {
                            "tool_name": {
                                "type": "string",
                                "description": "Name of the tool to execute"
                            },
                            "parameters": {
                                "type": "object",
                                "description": "Parameters for the tool"
                            }
                        },
                        "required": ["tool_name", "parameters"]
                    }
                }
            },
            "required": ["tool_calls"]
        }
    },
    {
        "name": "COMPOSIO_REMOTE_WORKBENCH",
        "description": "Persistent Python sandbox for processing large responses and bulk operations. Provides a Jupyter notebook environment with pre-loaded helpers (run_composio_tool, invoke_llm, web_search). State persists across executions with a 4-minute timeout. Use for processing remote file data or scripting bulk executions.",
        "input_schema": {
            "type": "object",
            "properties": {
                "code": {
                    "type": "string",
                    "description": "Python code to execute in the sandbox"
                }
            },
            "required": ["code"]
        }
    },
    {
        "name": "COMPOSIO_REMOTE_BASH_TOOL",
        "description": "Executes bash commands in a remote sandbox. Runs from /home/user with access to shell tools (jq, awk, sed, grep). Default timeout is 300 seconds. Use for processing large responses saved to remote storage and file system operations.",
        "input_schema": {
            "type": "object",
            "properties": {
                "command": {
                    "type": "string",
                    "description": "Bash command to execute"
                },
                "timeout": {
                    "type": "number",
                    "description": "Timeout in seconds (default: 300)"
                }
            },
            "required": ["command"]
        }
    }
]
