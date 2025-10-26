# OpenAI Realtime API Demo

This demo implements real-time **screen sharing + voice interaction** with OpenAI's Realtime API, serving as a prototype for Agen-Teach's Voice Stream and Screen Context Stream integration.

## Features

- 📺 **Screen capture** at ~1 FPS (configurable)
- 🎤 **Microphone streaming** (24kHz, 16-bit PCM mono)
- 💬 **Real-time AI responses** (text + audio)
- 🔄 **Event-based architecture** similar to Agen-Teach's EventLog

## Prerequisites

1. **OpenAI API Key** with Realtime API access
2. **Bun** runtime (already installed: `bun --version`)
3. **System permissions** for screen recording and microphone

## Installation

```bash
# Install dependencies
bun install
```

This installs:
- `ws` - WebSocket client
- `screenshot-desktop` - Native screen capture
- `sharp` - Fast JPEG encoding
- `node-record-lpcm16` - Microphone recording

## Setup

### 1. Set your OpenAI API Key

```bash
export OPENAI_API_KEY=sk-proj-...
```

Or add to your shell profile (`~/.zshrc`, `~/.bashrc`):

```bash
echo 'export OPENAI_API_KEY=sk-proj-...' >> ~/.zshrc
source ~/.zshrc
```

### 2. Grant System Permissions

macOS will prompt you to allow:
- **Screen Recording** (for screenshot-desktop)
- **Microphone Access** (for node-record-lpcm16)

If you don't get prompted, go to:
- **System Settings → Privacy & Security → Screen Recording**
- **System Settings → Privacy & Security → Microphone**

Add your terminal app (Terminal.app, iTerm2, etc.) to both lists.

## Usage

```bash
# Run the demo
bun run realtime

# Or directly
bun run src/realtime-demo.ts
```

### What it does:

1. Connects to `wss://api.openai.com/v1/realtime`
2. Captures your screen at ~1 FPS
3. Encodes frames as JPEG (960px width, quality 70%)
4. Streams microphone audio in 200ms chunks
5. Sends both to OpenAI's multimodal Realtime API
6. Prints AI responses to console

### Stop the demo:

Press **Ctrl+C** to gracefully shut down.

## Configuration

Edit `src/realtime-demo.ts` to customize:

```typescript
// Model selection
const MODEL = 'gpt-4o-realtime-preview-2024-12-17'; // or 'gpt-realtime-mini'

// Screen settings
const SCREEN_FPS = 1;        // Frames per second (1-3 recommended)
const SCREEN_WIDTH = 960;    // Downscale width (pixels)
const JPEG_QUALITY = 70;     // JPEG quality (0-100)

// Audio settings
const USE_AUDIO = true;      // Set false to disable audio
const SAMPLE_RATE = 24000;   // Audio sample rate (Hz)
const AUDIO_CHUNK_MS = 200;  // Chunk duration (ms)
```

## How It Works

### Architecture

```
┌─────────────┐
│  Screen     │ ─┐
│  Capture    │  │
└─────────────┘  │
                 ├──► ┌─────────────────┐      ┌──────────────┐
┌─────────────┐  │    │  WebSocket      │      │  OpenAI      │
│  Microphone │ ─┘    │  Event Stream   │ ◄──► │  Realtime    │
│  Audio      │       │  (JSON events)  │      │  API         │
└─────────────┘       └─────────────────┘      └──────────────┘
                             │
                             ▼
                      ┌─────────────┐
                      │  Console    │
                      │  Output     │
                      └─────────────┘
```

### Event Flow

**Outgoing (Client → Server):**
- `session.update` - Configure session settings
- `conversation.item.create` - Send image frame + message
- `response.create` - Request AI response
- `input_audio_buffer.append` - Stream audio chunks

**Incoming (Server → Client):**
- `session.created` - Session initialized
- `response.text.delta` - Streaming text response
- `response.audio.delta` - Streaming audio response
- `response.done` - Response completed
- `error` - Error event

### Image Processing Pipeline

```
screenshot-desktop
    ↓ (PNG Buffer)
sharp.resize(960px)
    ↓
sharp.jpeg(quality: 70)
    ↓
Buffer.toString('base64')
    ↓
data:image/jpeg;base64,...
```

### Audio Processing Pipeline

```
node-record-lpcm16
    ↓ (24kHz PCM16 mono)
200ms chunks
    ↓
Buffer.toString('base64')
    ↓
input_audio_buffer.append
```

## Cost Optimization

- **Reduce FPS**: Lower `SCREEN_FPS` (e.g., 0.5 = 1 frame per 2 seconds)
- **Lower resolution**: Decrease `SCREEN_WIDTH` (e.g., 640px)
- **Reduce quality**: Lower `JPEG_QUALITY` (e.g., 50)
- **Disable audio**: Set `USE_AUDIO = false`

**Rough token usage:**
- ~200-500 tokens per image frame (depends on content)
- At 1 FPS: ~12,000-30,000 tokens/minute for images
- Audio transcription adds additional tokens

## Integration with Agen-Teach

This demo provides a foundation for Agen-Teach's real-time streams:

### Voice Stream
The microphone streaming (`input_audio_buffer.append`) demonstrates:
- Low-latency audio capture (<200ms chunks)
- Continuous streaming to remote API
- Event-based processing

### Screen Context Stream
The screen capture loop demonstrates:
- Regular sampling of visual context
- Image encoding/compression
- Multimodal message construction

### Event Architecture
The WebSocket event handling mirrors Agen-Teach's EventLog pattern:
- Append-only event stream
- Typed events with timestamps
- Multiple event sources (screen, audio, responses)

### Next Steps for Agen-Teach Integration

1. **Replace OpenAI with Screenpipe:**
   - Use `@screenpipe/js` for screen/audio capture (like `test-screenpipe-sdk.ts`)
   - Keep the event-driven architecture

2. **Add EventLog persistence:**
   - Store events in SQLite or append-only log
   - Add event IDs and timestamps

3. **Connect to Shared Memory:**
   - Feed screen events to State Tables
   - Let Conversational Agent consume events

4. **Add the three agents:**
   - Conversational Agent (Claude with voice)
   - Executor Agent (MCP tools)
   - Orchestrator Agent (SkillSpec compiler)

## Troubleshooting

### Error: "OPENAI_API_KEY environment variable is not set"
```bash
export OPENAI_API_KEY=sk-proj-...
```

### Error: "Screen recording permission denied"
1. Go to **System Settings → Privacy & Security → Screen Recording**
2. Add your terminal app
3. Restart terminal

### Error: "Microphone permission denied"
1. Go to **System Settings → Privacy & Security → Microphone**
2. Add your terminal app
3. Restart terminal

### Audio not working
```bash
# Test microphone with sox (if installed)
rec -r 24000 -c 1 test.wav

# Or disable audio in the demo:
# Edit src/realtime-demo.ts and set: USE_AUDIO = false
```

### WebSocket connection fails
- Check your internet connection
- Verify API key is valid: `echo $OPENAI_API_KEY`
- Check API status: https://status.openai.com/

## Resources

- [OpenAI Realtime API Docs](https://platform.openai.com/docs/guides/realtime)
- [OpenAI Realtime API Reference](https://platform.openai.com/docs/api-reference/realtime)
- [Agen-Teach Architecture](./README.md)
- [Screenpipe Integration Test](./test-screenpipe-sdk.ts)

## License

Part of the Agen-Teach project.
