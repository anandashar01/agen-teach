# 🤖 Executor Agent

An intelligent executor agent powered by **Composio's Tool Router** and **Claude Sonnet 4.5** that can perform actions across 500+ applications.

## 🌟 Features

- **🧠 Claude Sonnet 4.5**: Latest and most powerful Claude model for reasoning
- **🛠 Tool Router**: Automatic tool discovery, authentication, and execution across 500+ apps
- **🔐 OAuth Flow**: Built-in authentication with "✅ Connected successfully" confirmation
- **⚡️ Parallel Execution**: Execute up to 20 tools simultaneously
- **🎯 6 Meta Tools**: Search, plan, connect, execute, workbench, bash
- **💬 Clean UI**: Modern chat interface with real-time updates

## 📦 Demo Toolkits

This demo includes 5 popular integrations:

1. **Slack** - Send messages, announcements, channel updates
2. **Gmail** - Send emails, read inbox, manage threads
3. **Notion** - Create pages, databases, update content
4. **Discord** - Post messages, manage channels
5. **Google Calendar** - Schedule meetings, list events, create invites

> 💡 The Tool Router can access all 500+ Composio integrations - customize via `.env`

## 🏗 Architecture

```
┌─────────────────┐
│   User Input    │
└────────┬────────┘
         │
         ▼
┌─────────────────────────────────────┐
│       FastAPI Backend               │
│  ┌──────────────────────────────┐  │
│  │  Composio Tool Router        │  │
│  │  creates MCP Session         │  │
│  └──────────┬───────────────────┘  │
│             │                       │
│             ▼                       │
│  ┌──────────────────────────────┐  │
│  │    MCP Client (Custom)       │  │
│  │  - Fetch tools from MCP      │  │
│  │  - Convert to Anthropic fmt  │  │
│  │  - Execute tool calls        │  │
│  └──────────┬───────────────────┘  │
│             │                       │
│             ▼                       │
│  ┌──────────────────────────────┐  │
│  │  Claude Sonnet 4.5           │  │
│  │  - Receives tools            │  │
│  │  - Calls meta tools          │  │
│  │  - Orchestrates workflow     │  │
│  └──────────────────────────────┘  │
└─────────────────────────────────────┘
```

### Why Custom MCP Client?

The **OpenAI Agents SDK** has built-in MCP support, but **Anthropic SDK** doesn't (yet). Our custom `MCPClient`:

1. Fetches tools from the Tool Router MCP endpoint
2. Converts MCP tool schemas → Anthropic format
3. Executes tool calls via MCP protocol when Claude requests them

This lets us use **Sonnet 4.5** with the full **Tool Router** capabilities! 🔥

## 🚀 Quick Start

### 1. Install Dependencies

```bash
pip install -r requirements.txt
```

### 2. Set Up Environment Variables

Create a `.env` file:

```bash
# Required
ANTHROPIC_API_KEY=sk-ant-...
COMPOSIO_API_KEY=your-composio-api-key

# Optional: Restrict toolkits (comma-separated)
ALLOWED_TOOLKITS=gmail,github,slack,notion,discord,google_calendar
```

Get your API keys:
- **Anthropic**: https://console.anthropic.com/
- **Composio**: https://platform.composio.dev/settings

### 3. Run the Server

```bash
python main.py
```

Or with uvicorn:

```bash
uvicorn main:app --reload --port 8000
```

### 4. Open the UI

Visit: **http://localhost:8000**

## 🎮 How to Use

### Step 1: Connect Toolkits

Click on any toolkit button (Slack, Gmail, etc.) to initiate OAuth connection.

You'll be redirected to authenticate, then see:
```
✅ Connected successfully!
You can close this tab and return to the app.
```

### Step 2: Start Chatting

Try these example prompts:

**Slack:**
```
"Announce build 1.2.3 succeeded in #eng-announcements"
"Send a message to @alice asking about the PR review"
```

**Gmail:**
```
"Email bob@example.com about tomorrow's standup at 9am"
"Search my inbox for messages from alice in the last week"
```

**Notion:**
```
"Create a page called 'Hackathon Notes' with a todo list"
"Update the Sprint Planning page with today's priorities"
```

**Discord:**
```
"Post 'Demo starting now 🚀' in #general"
"Send a DM to @user about the deployment"
```

**Google Calendar:**
```
"Schedule a sync with Alice tomorrow 2-2:30pm"
"List all my meetings for this week"
"Create a calendar event for the product launch on Friday at 3pm"
```

## 🧩 The 6 Meta Tools

The Tool Router exposes these powerful meta tools that Claude uses automatically:

### 1. `COMPOSIO_SEARCH_TOOLS`
Discovers available tools based on your task description.

**Example:** "I need to send a message" → Returns Slack, Discord, email tools

### 2. `COMPOSIO_CREATE_PLAN`
Generates execution plans for complex workflows.

**Example:** Multi-step automation with conditional logic

### 3. `COMPOSIO_MANAGE_CONNECTIONS`
Handles OAuth and authentication automatically.

**Returns:** Auth URLs when connection needed

### 4. `COMPOSIO_MULTI_EXECUTE_TOOL`
Executes up to 20 tools in parallel.

**Example:** Send email + create Notion page + post to Slack simultaneously

### 5. `COMPOSIO_REMOTE_WORKBENCH`
Python sandbox for data processing.

**Helpers:** `run_composio_tool()`, `invoke_llm()`, `web_search()`

### 6. `COMPOSIO_REMOTE_BASH_TOOL`
Bash sandbox for file operations.

**Tools:** jq, awk, sed, grep

## 📁 Project Structure

```
executor-agent/
├── main.py                 # FastAPI server + endpoints
├── config.py              # System prompt + settings
├── requirements.txt       # Python dependencies
├── .env                   # API keys (create this)
├── utils/
│   ├── mcp_client.py     # MCP protocol client
│   └── logger.py         # Logging configuration
├── static/
│   ├── index.html        # UI layout
│   └── app.js            # Frontend logic
└── README.md             # This file
```

## 🔧 API Endpoints

### `POST /api/session/create`
Creates a Tool Router session for a user.

**Request:**
```json
{
  "user_id": "user_123"
}
```

**Response:**
```json
{
  "success": true,
  "user_id": "user_123",
  "toolkits": ["slack", "gmail", ...],
  "tool_count": 6
}
```

### `POST /api/chat`
Send a chat message to the agent.

**Request:**
```json
{
  "user_id": "user_123",
  "message": "Send an email to alice@example.com",
  "conversation_history": []
}
```

**Response:**
```json
{
  "response": "✅ Email sent successfully!",
  "tool_calls": [
    {"name": "COMPOSIO_MULTI_EXECUTE_TOOL", "input": {...}}
  ],
  "stop_reason": "end_turn"
}
```

### `POST /api/connections/initiate`
Initiate OAuth connection for a toolkit.

**Request:**
```json
{
  "user_id": "user_123",
  "toolkit": "slack"
}
```

**Response:**
```json
{
  "success": true,
  "auth_url": "https://app.composio.dev/auth/slack?user_id=...",
  "toolkit": "slack"
}
```

### `GET /api/connections/callback`
OAuth callback handler - shows success page.

## 🎨 Customization

### Add More Toolkits

Edit `.env`:
```bash
ALLOWED_TOOLKITS=slack,gmail,notion,discord,google_calendar,github,linear,jira
```

### Modify System Prompt

Edit `config.py` → `SYSTEM_PROMPT` to change agent behavior.

### Change Model

Edit `main.py` → replace `claude-sonnet-4-5-20250929` with another model.

## 🐛 Troubleshooting

### "Session not found" error
- The session expired or wasn't created
- Refresh the page to create a new session

### Tools not appearing
- Check your `COMPOSIO_API_KEY` is valid
- Verify the MCP endpoint is accessible
- Check server logs for errors

### OAuth redirect issues
- Ensure your Composio account has the toolkit enabled
- Check redirect URI configuration in Composio dashboard

## 📚 Learn More

- **Composio Tool Router Docs**: https://docs.composio.dev/docs/tool-router/quick-start
- **Anthropic API Docs**: https://docs.anthropic.com/
- **MCP Protocol**: https://modelcontextprotocol.io/

## 🔥 What Makes This Special

1. **First Claude + Tool Router integration** - Most examples use OpenAI
2. **Custom MCP bridge** - Shows how to integrate any LLM with Tool Router
3. **Production-ready patterns** - Session management, error handling, async
4. **Clean UI** - Not just a CLI, actual web interface
5. **Meta tools exposed** - Claude can search, plan, connect, execute automatically

## 📝 License

MIT

## 🙌 Credits

Built with:
- [Composio](https://composio.dev) - Tool Router platform
- [Anthropic Claude](https://anthropic.com) - Sonnet 4.5 model
- [FastAPI](https://fastapi.tiangolo.com/) - Web framework

---

**Ready to build something amazing?** 🚀

Start the server and try: *"Send a team announcement on Slack about the new product launch"*
