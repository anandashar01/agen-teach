"""
MCP Client for Tool Router
Handles communication with Composio Tool Router MCP endpoint via SSE
"""
import httpx
from typing import List, Dict, Any, Optional
import logging
import json

logger = logging.getLogger("mcp_client")


class MCPClient:
    """Client for interacting with MCP endpoints via HTTP transport"""

    def __init__(self, session_url: str):
        self.session_url = session_url
        self.client = httpx.AsyncClient(timeout=60.0)
        self._tools_cache: Optional[List[Dict[str, Any]]] = None

    async def list_tools(self) -> List[Dict[str, Any]]:
        """Fetch available tools from the MCP endpoint"""
        if self._tools_cache:
            return self._tools_cache

        try:
            # MCP protocol: list tools via SSE (same as call_tool)
            response = await self.client.post(
                self.session_url,
                json={
                    "jsonrpc": "2.0",
                    "id": 1,
                    "method": "tools/list",
                    "params": {}
                },
                headers={
                    "Content-Type": "application/json",
                    "Accept": "application/json, text/event-stream"  # Both headers required!
                }
            )
            response.raise_for_status()

            # Parse SSE response
            response_text = response.text

            # SSE format: "event: message\ndata: {...}\n\n"
            for line in response_text.split('\n'):
                if line.startswith('data: '):
                    data_json = line[6:]  # Remove "data: " prefix
                    result = json.loads(data_json)

                    if "result" in result and "tools" in result["result"]:
                        tools = result["result"]["tools"]
                        logger.info(f"📦 Loaded {len(tools)} tools from Tool Router")
                        self._tools_cache = tools
                        return tools
                    elif "error" in result:
                        logger.error(f"Error listing tools: {result['error']}")
                        return []

            logger.error(f"No data found in SSE response")
            return []

        except Exception as e:
            logger.error(f"Failed to list tools: {e}")
            return []

    async def call_tool(self, tool_name: str, arguments: Dict[str, Any]) -> Dict[str, Any]:
        """Execute a tool via the MCP endpoint using SSE"""
        try:
            logger.info(f"🔧 Calling tool: {tool_name}")

            # MCP protocol via SSE: call tool with both Accept headers
            response = await self.client.post(
                self.session_url,
                json={
                    "jsonrpc": "2.0",
                    "id": 2,
                    "method": "tools/call",
                    "params": {
                        "name": tool_name,
                        "arguments": arguments
                    }
                },
                headers={
                    "Content-Type": "application/json",
                    "Accept": "application/json, text/event-stream"
                }
            )
            response.raise_for_status()

            # Parse SSE response
            response_text = response.text

            # SSE format: "event: message\ndata: {...}\n\n"
            # Extract JSON from data: lines
            for line in response_text.split('\n'):
                if line.startswith('data: '):
                    data_json = line[6:]  # Remove "data: " prefix
                    result = json.loads(data_json)

                    if "result" in result:
                        logger.info(f"✅ Tool {tool_name} completed successfully")
                        return result["result"]
                    elif "error" in result:
                        logger.error(f"❌ Tool {tool_name} failed: {result['error']}")
                        return {"error": result["error"]}

            logger.error(f"No data found in SSE response")
            return {"error": "No data in response"}

        except Exception as e:
            logger.error(f"❌ Tool execution failed: {e}")
            return {"error": str(e)}

    async def close(self):
        """Close the HTTP client"""
        await self.client.aclose()

    def convert_to_anthropic_format(self, tools: List[Dict[str, Any]]) -> List[Dict[str, Any]]:
        """Convert MCP tool schemas to Anthropic's tool format"""
        anthropic_tools = []

        for tool in tools:
            # MCP uses "inputSchema", Anthropic expects "input_schema"
            anthropic_tool = {
                "name": tool.get("name", ""),
                "description": tool.get("description", ""),
                "input_schema": tool.get("inputSchema", {})  # Note: MCP uses camelCase
            }
            anthropic_tools.append(anthropic_tool)

        return anthropic_tools
