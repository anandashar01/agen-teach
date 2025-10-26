# Multi-Agent AI Workflow Learning System

An innovative system that learns workflows by watching and listening as you demonstrate tasks. Through real-time collaboration between voice interaction, screen observation, and tool experimentation, it generates reusable AI Skills from your demonstrations.

## 🎯 Key Features

- **Voice-Guided Teaching**: Explain tasks naturally while the system listens and asks clarifying questions
- **Real-Time Screen Observation**: Watches your actions to understand the visual context of workflows
- **Parallel Multi-Agent Processing**: Three specialized agents work simultaneously to understand, experiment, and compile your workflow
- **Automatic Skill Generation**: Creates reusable Claude Skills with parameters, examples, and test cases
- **500+ Tool Integrations**: Executes workflows through MCP and Composio integrations (Slack, Gmail, Notion, Discord, etc.)
- **Live Feedback Loop**: See the skill being built in real-time as you demonstrate

## 🚀 Quick Start

### Prerequisites

- **Python 3.10+** for the executor agent
- **Node.js 18+** and npm for the UI
- **Bun runtime** for the main application
- **API Keys** (required):
  - `OPENAI_API_KEY` - For voice interaction and listening agent
  - `ANTHROPIC_API_KEY` - For the executor agent

### Installation & Setup

1. **Clone the repository**
```bash
git clone <repository-url>
cd <repository-name>
```

2. **Set up environment variables**

Create a `.env` file in the root directory:
```env
OPENAI_API_KEY=your_openai_api_key_here
ANTHROPIC_API_KEY=your_anthropic_api_key_here
```

3. **Install dependencies**

For the main application (Bun/Node):
```bash
bun install
```

For the UI:
```bash
cd src/ui
npm install
cd ../..
```

For the executor agent:
```bash
cd executor-agent
pip install -r requirements.txt
cd ..
```

### Running the System

You'll need to run three components in separate terminals:

**Terminal 1 - Start the Executor Server:**
```bash
cd executor-agent
python main.py
```
The executor will start on `http://localhost:8000`

**Terminal 2 - Start the Main Application:**
```bash
bun src/main.ts
```
This starts the voice agent, listener agent, and WebSocket bridge on `ws://localhost:8080`

**Terminal 3 - Launch the Desktop UI:**
```bash
cd src/ui
npm run tauri dev
```
This opens the Tauri desktop application with the teaching interface

## 🏗️ Architecture

### System Overview

```
┌─────────────────────────────────────────────────────────┐
│                    Desktop UI (Tauri)                    │
│         Transparent overlay with real-time panels        │
└────────────────────┬────────────────────────────────────┘
                      │ WebSocket (ws://localhost:8080)
┌─────────────────────┴────────────────────────────────────┐
│                   Main Application (Bun)                  │
│  ┌──────────────┐ ┌──────────────┐ ┌──────────────┐    │
│  │ Voice Agent  │ │Listener Agent│ │ Skill Builder│    │
│  │   (OpenAI)   │ │ (Detection)  │ │  (Generator) │    │
│  └──────┬───────┘ └──────┬───────┘ └──────┬───────┘    │
│         │                 │                 │            │
│  ┌──────┴─────────────────┴─────────────────┴──────┐    │
│  │              Event Bus (Pub/Sub)                 │    │
│  │        Shared memory for all agents              │    │
│  └──────────────────┬───────────────────────────────┘    │
│                     │                                     │
│  ┌──────────────────┼───────────────────────────────┐    │
│  │   Input Streams  │  Screen Capture (2 FPS)       │    │
│  │                  │  Audio Stream (24kHz)         │    │
│  │                  │  User Actions & Events        │    │
│  └──────────────────────────────────────────────────┘    │
└──────────────────────────┬───────────────────────────────┘
                           │ HTTP (localhost:8000)
┌──────────────────────────┴───────────────────────────────┐
│              Executor Agent (Python/FastAPI)              │
│     Claude Sonnet 3.5 + Composio Tools + MCP Client      │
└───────────────────────────────────────────────────────────┘
```

### Three Concurrent Agents

1. **Voice Agent** (Synchronous)
   - Powered by OpenAI Realtime API (gpt-realtime-mini)
   - Maintains voice dialogue with the user
   - Asks clarifying questions about the workflow
   - Processes screen context at 0.5 FPS

2. **Listener Agent** (Asynchronous)
   - Monitors combined event stream (frames + conversation)
   - Detects completed workflow actions using GPT-4-mini
   - Uses 8-second sliding window analysis
   - Triggers skill generation when patterns detected

3. **Executor Agent** (Asynchronous)
   - Powered by Claude Sonnet 3.5
   - Attempts to replicate detected actions
   - Access to 500+ tool integrations via MCP/Composio
   - Executes up to 20 parallel tool calls
   - Returns results for validation

## 📁 Project Structure

```
.
├── src/                    # Main TypeScript application (Bun)
│   ├── main.ts            # Entry point
│   ├── config.ts          # Configuration settings
│   ├── agents/            # AI agent implementations
│   │   ├── listener-ai.ts # Action detection agent
│   │   ├── bundler-stub.ts
│   │   └── executor-stub.ts
│   ├── bridge/            # WebSocket server for UI
│   ├── data-bus/          # Event pub/sub system
│   ├── screen-capture/    # Screen capture utilities
│   ├── voice-agent/       # OpenAI Realtime voice
│   ├── services/          # Skill generation service
│   └── ui/                # React + Tauri desktop app
│       ├── package.json
│       ├── src/           # React components
│       └── src-tauri/     # Tauri configuration
├── executor-agent/         # Python FastAPI backend
│   ├── main.py           # FastAPI server
│   ├── config.py         # Configuration
│   ├── requirements.txt  # Python dependencies
│   └── static/           # Web UI for executor
├── docs/                  # Documentation
└── package.json          # Root Node.js config
```

## ⚙️ Configuration

### Environment Variables

Required in `.env`:
```env
# Required API Keys
OPENAI_API_KEY=sk-...        # OpenAI API key for voice and listener agents
ANTHROPIC_API_KEY=sk-ant-... # Anthropic API key for executor agent

# Optional Configuration
OPENAI_MODEL=gpt-4o-realtime-mini  # Voice agent model
LISTENER_MODEL=gpt-4o-mini         # Listener detection model
EXECUTOR_MODEL=claude-3-5-sonnet    # Executor model
```

### Key Configuration Parameters

In `src/config.ts`:
```typescript
// Screen capture settings
CAPTURE_FPS: 2                    // Frames per second for capture
SCREEN_WIDTH: 960                 // Resize width in pixels
JPEG_QUALITY: 70                  // JPEG compression quality

// Voice agent settings
VOICE_AGENT_FPS: 0.5             // Frame rate for OpenAI context
MAX_FRAME_CONTEXT: 50            // Maximum frames in context

// Listener agent settings
LISTENER_FPS: 1                  // Processing frame rate
SLIDING_WINDOW_SECONDS: 8        // Analysis window size
BATCH_INTERVAL_SECONDS: 6        // Batch processing interval

// Frame detection
CHANGE_THRESHOLD: 0.02           // 2% change threshold
COOLDOWN_MS: 500                 // Milliseconds between captures
```

## 🔧 Development

### Running in Development Mode

1. **Start all services** (follow Quick Start above)

2. **Monitor logs** in each terminal:
   - Executor agent logs: FastAPI/Uvicorn output
   - Main application: Bun console output
   - UI: Tauri dev server output

3. **Access interfaces**:
   - Desktop UI: Automatically opens via Tauri
   - Executor Web UI: `http://localhost:8000`
   - WebSocket debugging: `ws://localhost:8080`

### WebSocket Event Types

The system communicates via WebSocket with these event types:

```typescript
type EventType =
  | 'frame'              // Screen capture frame
  | 'audio_transcript'   // Voice transcription
  | 'voice_response'     // AI voice response
  | 'action_detected'    // Detected user action
  | 'action_bundled'     // Grouped actions
  | 'execution_result'   // Tool execution result
  | 'skill_generation_request'  // Trigger skill creation
  | 'skill_generated'    // Generated skill output
```

### Triggering Skill Generation

Say "generate the skill" during a demonstration to trigger skill compilation. The system will:
1. Analyze all captured actions and context
2. Generate a structured skill specification
3. Create test cases and examples
4. Output a reusable Claude Skill

## 🐛 Troubleshooting

### Common Issues

**"API key not found" errors**
- Ensure both `OPENAI_API_KEY` and `ANTHROPIC_API_KEY` are set in your `.env` file
- Restart all services after adding keys

**Executor not connecting**
- Verify Python 3.10+ is installed: `python --version`
- Check executor is running on port 8000: `curl http://localhost:8000`
- Look for errors in executor terminal output

**UI not showing screen captures**
- Check WebSocket connection at `ws://localhost:8080`
- Verify screen permissions are granted (macOS: System Preferences > Security & Privacy)
- Ensure main application is running (`bun src/main.ts`)

**Voice not working**
- Check microphone permissions
- Verify OpenAI API key has Realtime API access
- Monitor console for audio stream errors

**High CPU usage**
- Adjust `CAPTURE_FPS` in config (lower = less CPU)
- Reduce `SCREEN_WIDTH` for smaller images
- Increase frame change detection threshold

## 📚 Resources

- [OpenAI Realtime API](https://platform.openai.com/docs/guides/realtime)
- [Anthropic Claude Documentation](https://docs.anthropic.com)
- [Tauri Framework](https://v2.tauri.app)
- [MCP Protocol](https://modelcontextprotocol.io)
- [Composio Tools](https://composio.dev)

## 🤝 Contributing

### Development Setup

1. Fork the repository
2. Create a feature branch: `git checkout -b feature-name`
3. Make your changes
4. Run tests: `bun test` (main app), `pytest` (executor)
5. Submit a pull request

### Code Style

- TypeScript: Follow existing patterns, use types extensively
- Python: PEP 8 compliance, type hints required
- Comments: Explain "why" not "what"
- Commits: Conventional commit format

## 📄 License

[License information here]

---

Built with ❤️ using OpenAI, Anthropic Claude, and open-source technologies.