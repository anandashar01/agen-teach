"""
Executor Agent - Powered by Composio Tool Router + Claude Sonnet 4.5
"""
import os
from typing import List, Dict, Any, Optional, Set
from fastapi import FastAPI, Request, HTTPException, WebSocket, WebSocketDisconnect
from fastapi.responses import HTMLResponse, JSONResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel
from anthropic import Anthropic
from composio import Composio
from dotenv import load_dotenv
import json

from utils.mcp_client import MCPClient
from utils.logger import init_logger
from utils.meta_tools import META_TOOLS
from utils.audit_logger import AuditLogger
from config import SYSTEM_PROMPT, DEFAULT_TOOLKITS

# Load environment variables
load_dotenv()

# Initialize logger
logger = init_logger()

# Initialize Audit Logger for training data
audit_logger = AuditLogger()

# Initialize Anthropic client
anthropic_client = Anthropic(api_key=os.getenv("ANTHROPIC_API_KEY"))

# Initialize Composio
composio = Composio(api_key=os.getenv("COMPOSIO_API_KEY"))

# FastAPI app
app = FastAPI(title="Executor Agent")

# Mount static files
app.mount("/static", StaticFiles(directory="static"), name="static")

# In-memory session storage (use Redis/DB in production)
sessions: Dict[str, Dict[str, Any]] = {}

# WebSocket connections for real-time UI updates
active_connections: Set[WebSocket] = set()


async def broadcast_to_ui(event_type: str, data: Dict[str, Any]):
    """Broadcast events to all connected UI clients"""
    message = json.dumps({"type": event_type, "data": data})
    disconnected = set()
    
    for connection in active_connections:
        try:
            await connection.send_text(message)
        except Exception:
            disconnected.add(connection)
    
    # Remove disconnected clients
    active_connections.difference_update(disconnected)


class ChatRequest(BaseModel):
    user_id: str
    message: str
    conversation_history: Optional[List[Dict[str, Any]]] = None


@app.on_event("startup")
async def startup_event():
    logger.info("🚀 Executor Agent starting up...")
    logger.info(f"📦 Demo toolkits: {DEFAULT_TOOLKITS}")


@app.get("/", response_class=HTMLResponse)
async def root():
    """Serve the main UI"""
    with open("static/index.html") as f:
        return HTMLResponse(content=f.read())


@app.websocket("/ws")
async def websocket_endpoint(websocket: WebSocket):
    """WebSocket endpoint for real-time UI updates"""
    await websocket.accept()
    active_connections.add(websocket)
    logger.info(f"🔌 WebSocket client connected (total: {len(active_connections)})")
    
    try:
        # Keep connection alive and listen for client messages
        while True:
            await websocket.receive_text()
    except WebSocketDisconnect:
        active_connections.discard(websocket)
        logger.info(f"🔌 WebSocket client disconnected (total: {len(active_connections)})")


@app.post("/api/session/create")
async def create_session(request: Dict[str, str]):
    """Create a new Tool Router session for a user"""
    user_id = request.get("user_id")
    if not user_id:
        raise HTTPException(status_code=400, detail="user_id is required")

    try:
        # Get allowed toolkits from env or use defaults
        allowed_toolkits_env = os.getenv("ALLOWED_TOOLKITS")
        if allowed_toolkits_env:
            toolkits = [t.strip() for t in allowed_toolkits_env.split(",")]
        else:
            toolkits = DEFAULT_TOOLKITS

        logger.info(f"🔧 Creating Tool Router session for {user_id}")
        logger.info(f"📦 Allowed toolkits: {toolkits}")

        # Create Tool Router session
        session = composio.experimental.tool_router.create_session(
            user_id=user_id,
            toolkits=toolkits
        )

        # Initialize MCP client (for executing tool calls)
        mcp_client = MCPClient(session_url=session.url)

        # Fetch ACTUAL tool schemas from the MCP endpoint
        mcp_tools = await mcp_client.list_tools()

        if not mcp_tools:
            logger.error("❌ Failed to fetch tools from MCP endpoint, falling back to hardcoded schemas")
            from utils.meta_tools import META_TOOLS
            anthropic_tools = META_TOOLS
        else:
            # Convert MCP tool format to Anthropic format
            anthropic_tools = mcp_client.convert_to_anthropic_format(mcp_tools)
            logger.info(f"📦 Fetched {len(anthropic_tools)} tools from MCP endpoint")

        # Get connected apps for this user
        try:
            # Use the correct Composio API to get connections
            connections = composio.get_connections(entity_id=user_id)
            connected_apps = [conn.appUniqueId.lower() if hasattr(conn, 'appUniqueId') else conn.app.lower() for conn in connections]
            logger.info(f"🔗 Connected apps for {user_id}: {connected_apps}")
        except Exception as e:
            logger.warning(f"⚠️ Could not fetch connections: {e}")
            connected_apps = []

        # Store session
        sessions[user_id] = {
            "session": session,
            "mcp_client": mcp_client,
            "tools": anthropic_tools,
            "toolkits": toolkits,
            "connected_apps": connected_apps
        }

        logger.info(f"✅ Session created with {len(anthropic_tools)} meta tools available")

        return {
            "success": True,
            "user_id": user_id,
            "toolkits": toolkits,
            "tool_count": len(anthropic_tools),
            "connected_apps": connected_apps
        }

    except Exception as e:
        import traceback
        logger.error(f"❌ Failed to create session: {e}")
        logger.error(f"Full traceback: {traceback.format_exc()}")
        raise HTTPException(status_code=500, detail=str(e))


@app.post("/api/chat")
async def chat(request: ChatRequest):
    """Handle chat messages with Claude + Tool Router"""
    user_id = request.user_id

    # Ensure session exists
    if user_id not in sessions:
        raise HTTPException(
            status_code=404,
            detail="Session not found. Please create a session first."
        )

    session_data = sessions[user_id]
    mcp_client = session_data["mcp_client"]
    tools = session_data["tools"]

    try:
        # Build conversation history
        conversation = request.conversation_history or []
        conversation.append({
            "role": "user",
            "content": request.message
        })

        logger.info(f"💬 User: {request.message}")

        # Agentic loop: keep calling tools until Claude is done
        all_tool_calls = []
        max_iterations = 20  # Prevent infinite loops (increased from 10)
        iteration = 0

        while iteration < max_iterations:
            iteration += 1
            logger.info(f"🔄 Agentic loop iteration {iteration}")

            # Force tool use ONLY on first iteration to prevent hallucination
            # After that, let Claude decide when it's done
            if iteration == 1:
                response = anthropic_client.messages.create(
                    model="claude-sonnet-4-5-20250929",
                    max_tokens=4096,
                    system=SYSTEM_PROMPT,
                    messages=conversation,
                    tools=tools,
                    tool_choice={"type": "any"}  # Force first tool call
                )
            else:
                response = anthropic_client.messages.create(
                    model="claude-sonnet-4-5-20250929",
                    max_tokens=4096,
                    system=SYSTEM_PROMPT,
                    messages=conversation,
                    tools=tools  # Let Claude decide after first iteration
                )

            # Check if Claude wants to use tools
            tool_uses = []
            text_response = ""

            for block in response.content:
                if block.type == "text":
                    text_response += block.text
                elif block.type == "tool_use":
                    tool_uses.append(block)

            # If no tool use, we're done!
            if not tool_uses:
                logger.info(f"✅ Agent finished after {iteration} iterations")
                logger.info(f"🤖 Final response: {text_response}")

                # Log the full conversation for training
                audit_logger.log_conversation(
                    user_id=user_id,
                    session_id=user_id,
                    user_message=request.message,
                    assistant_response=text_response,
                    tool_calls=all_tool_calls,
                    iterations=iteration,
                    stop_reason=response.stop_reason
                )

                # Extract actual API calls for UI display
                actual_api_calls = audit_logger.extract_actual_api_calls(all_tool_calls)

                # Get updated connection status after potential authentication
                try:
                    connections = composio.get_connections(entity_id=user_id)
                    connected_apps = [conn.appUniqueId.lower() if hasattr(conn, 'appUniqueId') else conn.app.lower() for conn in connections]
                    sessions[user_id]["connected_apps"] = connected_apps
                    logger.info(f"🔗 Updated connected apps: {connected_apps}")
                except Exception as e:
                    logger.warning(f"⚠️ Could not fetch updated connections: {e}")
                    connected_apps = sessions[user_id].get("connected_apps", [])

                # Broadcast to UI
                logger.info(f"📡 Broadcasting to {len(active_connections)} UI clients")
                await broadcast_to_ui("execution_complete", {
                    "user_id": user_id,
                    "user_message": request.message,
                    "assistant_response": text_response,
                    "tool_calls": actual_api_calls,
                    "connected_apps": connected_apps
                })
                logger.info("✅ Broadcast complete")

                return {
                    "response": text_response,
                    "tool_calls": actual_api_calls,  # Return actual API calls, not meta tools
                    "stop_reason": response.stop_reason,
                    "connected_apps": connected_apps
                }

            # Execute tools via MCP
            tool_results = []
            for tool_use in tool_uses:
                logger.info(f"🔧 Executing tool: {tool_use.name}")
                logger.info(f"🔧 Tool arguments: {tool_use.input}")

                # Timing the tool execution
                import time
                start_time = time.time()

                try:
                    result = await mcp_client.call_tool(
                        tool_name=tool_use.name,
                        arguments=tool_use.input
                    )
                    execution_time_ms = (time.time() - start_time) * 1000
                    success = True
                    error = None

                    logger.info(f"🔧 Tool result: {str(result)[:500]}...")

                except Exception as e:
                    execution_time_ms = (time.time() - start_time) * 1000
                    success = False
                    error = str(e)
                    result = f"Error: {error}"
                    logger.error(f"❌ Tool execution failed: {error}")

                # Log to audit
                audit_logger.log_tool_call(
                    user_id=user_id,
                    session_id=user_id,  # Using user_id as session_id for now
                    tool_name=tool_use.name,
                    tool_input=tool_use.input,
                    tool_output=result,
                    success=success,
                    error=error,
                    execution_time_ms=execution_time_ms
                )

                tool_results.append({
                    "type": "tool_result",
                    "tool_use_id": tool_use.id,
                    "content": str(result)
                })

                all_tool_calls.append({"name": tool_use.name, "input": tool_use.input})

            # Continue conversation with tool results
            conversation.append({"role": "assistant", "content": response.content})
            conversation.append({"role": "user", "content": tool_results})

        # Max iterations reached
        logger.warning(f"⚠️ Max iterations ({max_iterations}) reached, stopping")

        # Extract actual API calls for UI display
        actual_api_calls = audit_logger.extract_actual_api_calls(all_tool_calls)

        # Get updated connection status
        try:
            connections = composio.get_connections(entity_id=user_id)
            connected_apps = [conn.appUniqueId.lower() if hasattr(conn, 'appUniqueId') else conn.app.lower() for conn in connections]
            sessions[user_id]["connected_apps"] = connected_apps
        except Exception as e:
            logger.warning(f"⚠️ Could not fetch updated connections: {e}")
            connected_apps = sessions[user_id].get("connected_apps", [])

        # Broadcast to UI
        max_iter_response = "I've reached the maximum number of tool calls. Please try again with a simpler request."
        logger.info(f"📡 Broadcasting max_iterations to {len(active_connections)} UI clients")
        await broadcast_to_ui("execution_complete", {
            "user_id": user_id,
            "user_message": request.message,
            "assistant_response": max_iter_response,
            "tool_calls": actual_api_calls,
            "connected_apps": connected_apps
        })
        logger.info("✅ Broadcast complete")

        return {
            "response": max_iter_response,
            "tool_calls": actual_api_calls,  # Return actual API calls, not meta tools
            "stop_reason": "max_iterations",
            "connected_apps": connected_apps
        }

    except Exception as e:
        logger.error(f"❌ Chat error: {e}")
        raise HTTPException(status_code=500, detail=str(e))


# Connections are now handled automatically by Claude via COMPOSIO_MANAGE_CONNECTIONS


@app.get("/health")
async def health():
    """Health check endpoint"""
    return {"status": "healthy", "sessions": len(sessions)}


@app.get("/api/audit/stats")
async def get_audit_stats():
    """Get statistics about tool usage"""
    stats = audit_logger.get_tool_stats()
    return stats


@app.get("/api/audit/export")
async def export_training_data():
    """Export all sessions as training data"""
    training_data = audit_logger.export_training_data()
    return {
        "success": True,
        "count": len(training_data),
        "file": "logs/training_data.json",
        "message": f"Exported {len(training_data)} training examples"
    }


@app.get("/api/audit/claude-skills")
async def export_claude_skills(session_index: int = -1):
    """Export a session as Claude Skills .md file showing actual API calls"""
    file_path = audit_logger.export_claude_skills(session_index=session_index)
    if file_path:
        return {
            "success": True,
            "file": file_path,
            "message": f"Exported Claude Skills workflow to {file_path}"
        }
    else:
        return {
            "success": False,
            "message": "No sessions found to export"
        }


if __name__ == "__main__":
    import uvicorn
    uvicorn.run(app, host="0.0.0.0", port=8000)
