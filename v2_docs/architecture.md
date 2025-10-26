# Agen-Teach V2 Architecture

## Overview

Agen-Teach V2 implements a **multi-agent system** for teaching AI agents through demonstration. The user demonstrates a workflow while **Voice Agent** conducts a synchronous conversation to understand the task. Meanwhile, **async agents** monitor actions, bundle context, and attempt replication using MCP tools.

## High-Level Task

**Goal**: Enable users to teach workflows by:
1. **Demonstrating** actions on screen
2. **Explaining** through natural voice conversation
3. **System producing** comprehensive action descriptions
4. **Automated replication** via MCP tools

**Output**: Structured action logs and eventually compilable Claude Skills

---

## Multi-Agent Architecture

```
┌─────────────────────────────────────────────────────────┐
│                  User Input                             │
│  ┌────────────┐              ┌───────────────┐         │
│  │   Audio    │              │  Screen       │         │
│  │   Stream   │              │  Actions      │         │
│  └──────┬─────┘              └───────┬───────┘         │
└─────────┼────────────────────────────┼─────────────────┘
          │                            │
          │                            ▼
          │                   ┌────────────────┐
          │                   │ Screen Capture │
          │                   │  (Base FPS)    │
          │                   └────────┬───────┘
          │                            │
          │                            │ Publishes frames
          │                            ▼
          │                   ┌────────────────────┐
          │                   │   DATA BUS         │
          │                   │                    │
          │                   │ • Screen frames    │
          │                   │ • Timestamps       │
          │                   └────────┬───────────┘
          │                            │
          │                            │ Subscribes @ FPS
          │                            ▼
          │                   ┌────────────────────┐
          └──────────────────►│  VOICE AGENT       │
                              │  (SYNC)            │
                              │                    │
                              │ • Realtime API     │
                              │ • Voice-to-voice   │
                              │ • Task dialogue    │
                              │ • Ask questions    │
                              │ • Understand WHY   │
                              │                    │
                              │ FPS: Configurable  │
                              └────────┬───────────┘
                                       │
                                       │ Publishes:
                                       │ • Audio transcripts
                                       │ • Voice responses
                                       │ • Conversation events
                                       ▼
                              ┌────────────────────┐
                              │   DATA BUS         │
                              │  (Combined Stream) │
                              │                    │
                              │ • Screen frames    │
                              │ • Audio transcripts│
                              │ • Voice responses  │
                              │ • Timestamps       │
                              └────────┬───────────┘
                                       │
                                       │ Monitors combined stream
                                       ▼
                              ┌────────────────────────┐
                              │  LISTENER AGENT        │
                              │  (ASYNC)               │
                              │                        │
                              │ • Monitors frames +    │
                              │   conversation         │
                              │ • Detects actions      │
                              │ • Determines context   │
                              │   window               │
                              │                        │
                              │ FPS: Configurable      │
                              └────────┬───────────────┘
                                       │
                                       │ Triggers on
                                       │ action detection
                                       ▼
                              ┌────────────────────┐
                              │  BUNDLER AGENT     │
                              │  (ASYNC)           │
                              │                    │
                              │ Receives:          │
                              │ • Frame chunk      │
                              │ • Conversation     │
                              │   transcript       │
                              │ • Timestamps       │
                              │                    │
                              │ Outputs:           │
                              │ • Comprehensive    │
                              │   action desc.     │
                              └────────┬───────────┘
                                       │
                                       ▼
                              ┌────────────────────┐
                              │ EXECUTOR AGENT     │
                              │ (ASYNC)            │
                              │                    │
                              │ • Receives action  │
                              │   description      │
                              │ • Tries MCP tools  │
                              │ • Reports results  │
                              └────────────────────┘
```

---

## Agent Roles

### 1. Voice Agent (SYNCHRONOUS)

**Purpose**: Conduct real-time voice conversation to understand the user's task

**Implementation**: OpenAI Realtime API (gpt-realtime-mini) - Voice-to-Voice

**Inputs**:
- Audio stream from user (microphone, full real-time)
- Screen frames from data bus (at `VOICE_AGENT_FPS`)

**Outputs**:
- Voice responses (spoken audio played to user)
- Text transcripts (published to data bus)
- Published events: audio transcripts, voice responses, conversation state

**Key Responsibilities**:
- Ask clarifying questions: "What are you building?", "Should this work for all file types?"
- Surface edge cases: "What if the file doesn't exist?"
- Confirm understanding: "So you want to automate X when Y happens?"
- **NOT**: Describe what's on screen (passive visual context only)

**User-Facing**: YES - immediate synchronous dialogue

**Configuration**:
- `VOICE_AGENT_FPS`: Frames per second sent to voice agent

---

### 2. Listener Agent (ASYNCHRONOUS)

**Purpose**: Monitor the combined event stream (frames + conversation) to detect when user performs an action

**Implementation**: Claude Messages API with vision

**Inputs**:
- **Combined stream** from data bus:
  - Screen frames (at `LISTENER_FPS`)
  - Audio transcripts from user
  - Voice agent responses
  - Timestamps

**Outputs**:
- Action detection trigger
- Context window info (timestamp, frame indices)
- Event published to data bus: `action_detected`

**Key Responsibilities**:
- Monitor BOTH visual changes AND conversation context
- Detect: clicks, typing, navigation, file operations, etc.
- Correlate screen changes with user speech (e.g., "then I click here" + visual change)
- Determine action boundaries (start/end frames)
- Trigger bundler with context window

**User-Facing**: NO - background process

**Configuration**:
- `LISTENER_FPS`: Frames per second for action detection

**Detection Strategy** (to be implemented):
- Visual change detection (frame differencing)
- Conversation cues ("I click", "then I", "now I")
- LLM-based pattern recognition
- Combination of all approaches

**Key Insight**: Listener uses BOTH modalities - it doesn't just watch screens, it listens to the conversation to understand WHEN actions happen

---

### 3. Bundler Agent (ASYNCHRONOUS)

**Purpose**: Create comprehensive action descriptions from detected actions

**Implementation**: Claude Messages API

**Inputs**:
- Chunk of visual stream (frames before/during/after action)
- Frame descriptions (from listener or separate extraction)
- Conversation transcript with timestamps
- Action detection metadata

**Outputs**:
- Comprehensive action description
- Example: "At 14:32:15, while saying 'then I submit the form', user clicked the green Submit button located at top-right (coordinates x:1200, y:50) in the Chrome browser"

**Key Responsibilities**:
- Correlate visual changes with user speech
- Extract precise action details (what, where, when, why)
- Include context from surrounding conversation
- Produce structured, parseable descriptions

**User-Facing**: NO - background process

**Configuration**:
- `BUNDLER_CONTEXT_WINDOW`: Seconds/frames before+after action

---

### 4. Executor Agent (ASYNCHRONOUS)

**Purpose**: Attempt to replicate user actions using MCP tools

**Implementation**: Claude with MCP tools

**Inputs**:
- Comprehensive action description from bundler

**Outputs**:
- MCP tool execution results
- Success/failure status
- Error messages or missing tool escalations

**Key Responsibilities**:
- Parse action descriptions
- Map actions to available MCP tools
- Execute tool calls with appropriate parameters
- Handle errors and retry logic
- Escalate when tools are missing

**User-Facing**: NO - background process, but results may surface to voice agent

**Configuration**:
- `EXECUTOR_TIMEOUT`: Max time for tool execution

---

## Data Bus Architecture

### Event Schema

All events published to the data bus follow this structure:

```typescript
interface BusEvent {
  id: string;              // evt-{uuid}
  timestamp: number;       // Unix timestamp (ms)
  source: 'capture' | 'voice' | 'listener' | 'bundler' | 'executor';
  type: 'frame' | 'audio_transcript' | 'voice_response' | 'action_detected' | 'action_bundled' | 'execution_result';
  payload: any;            // Event-specific data
}
```

### Event Types

1. **`frame`** - Screen capture
```typescript
{
  type: 'frame',
  source: 'capture',
  payload: {
    image: string;           // base64 data URL
    width: number;
    height: number;
    sequence: number;        // Frame sequence number
  }
}
```

2. **`audio_transcript`** - User speech transcription
```typescript
{
  type: 'audio_transcript',
  source: 'voice',
  payload: {
    text: string;
    isFinal: boolean;
  }
}
```

3. **`voice_response`** - Voice agent response
```typescript
{
  type: 'voice_response',
  source: 'voice',
  payload: {
    text: string;
    responseId: string;
  }
}
```

4. **`action_detected`** - Listener detected action
```typescript
{
  type: 'action_detected',
  source: 'listener',
  payload: {
    startTime: number;
    endTime: number;
    startFrame: number;
    endFrame: number;
    confidence: number;
  }
}
```

5. **`action_bundled`** - Comprehensive description
```typescript
{
  type: 'action_bundled',
  source: 'bundler',
  payload: {
    actionId: string;
    description: string;
    timestamp: number;
    context: {
      frames: string[];      // Frame IDs
      transcript: string;    // Relevant conversation
    }
  }
}
```

6. **`execution_result`** - MCP execution outcome
```typescript
{
  type: 'execution_result',
  source: 'executor',
  payload: {
    actionId: string;
    success: boolean;
    toolCalls: Array<{
      tool: string;
      params: any;
      result: any;
    }>;
    error?: string;
  }
}
```

### Subscription Model

Agents subscribe to relevant events at their configured FPS:

- **Voice Agent**: Subscribes to `frame` at `VOICE_AGENT_FPS`
- **Listener Agent**: Subscribes to `frame` at `LISTENER_FPS`
- **Bundler Agent**: Triggered by `action_detected`, fetches historical frames + transcripts
- **Executor Agent**: Triggered by `action_bundled`

---

## FPS Configuration Strategy

### Purpose
Different agents need different frame rates:
- Voice Agent: Enough context to understand task (low FPS ok)
- Listener: High enough to detect actions reliably (higher FPS)
- Base Capture: Highest rate to preserve all details

### Configuration File

```typescript
// config.ts
export const CONFIG = {
  // Base screen capture rate
  CAPTURE_FPS: 2,

  // Voice agent receives frames at this rate
  VOICE_AGENT_FPS: 0.5,  // Every 2 seconds

  // Listener monitors at this rate
  LISTENER_FPS: 1,  // Every second

  // Bundler context window
  BUNDLER_CONTEXT_SECONDS: 5,  // 5 seconds before+after action

  // Image quality/size
  IMAGE_WIDTH: 960,
  IMAGE_QUALITY: 70,

  // Executor settings
  EXECUTOR_TIMEOUT: 30000,  // 30 seconds
};
```

### Tuning Strategy

Start with conservative values and tune based on:
- **Latency**: Lower FPS = less data, faster processing
- **Accuracy**: Higher FPS = better action detection
- **Cost**: More frames = more API tokens
- **User experience**: Voice agent responsiveness

Monitor metrics:
- Action detection accuracy
- Voice agent response time
- API token usage
- System resource utilization

---

## Sync vs. Async Paths

### Synchronous Path (User-Facing)

```
User speaks → Voice Agent → Response
     ↑_________________________↓
         Real-time dialogue
```

- **Latency target**: < 1 second response time
- **User experience**: Conversational, immediate
- **Blocks user**: NO - they continue demonstrating

### Asynchronous Path (Background)

```
Screen changes → Listener → Bundler → Executor → EventLog
                    ↓
              (No user wait)
```

- **Latency target**: Best effort (< 10 seconds ideal)
- **User experience**: Invisible, non-blocking
- **Blocks user**: NO - runs in background

### Future: Feedback Loop

Later, async agents can surface results to voice agent:

```
Executor: "I couldn't find an MCP tool for that action"
    ↓
Voice Agent: "I noticed you clicked X. I don't have a tool for that yet. Should we record it as a custom action?"
```

---

## Technology Stack

### Voice Agent
- **OpenAI Realtime API**: gpt-realtime-mini
- **Audio**: WebSocket PCM16 streaming
- **Images**: Base64 JPEG in conversation items

### Async Agents
- **Claude Messages API**: For vision and reasoning
- **MCP Tools**: For action execution

### Data Bus
- **Implementation**: In-memory event queue (v1)
- **Future**: Redis/message queue for persistence

### Storage
- **EventLog**: Append-only storage of all events
- **Future**: SQLite or PostgreSQL

---

## Implementation Phases

### Phase 1: Voice Agent + Data Bus (CURRENT SCOPE)
- ✅ Voice agent with Realtime API
- ✅ Data bus implementation
- ✅ Frame capture and distribution
- ✅ Configurable FPS
- ❌ Async agents (stubbed only)

### Phase 2: Listener Agent
- Action detection logic
- Frame differencing
- LLM-based action recognition
- Trigger mechanism

### Phase 3: Bundler Agent
- Context window extraction
- Transcript correlation
- Action description generation
- Structured output format

### Phase 4: Executor Agent
- MCP tool integration
- Action → tool mapping
- Execution and retry logic
- Error handling and escalation

### Phase 5: Feedback Loop
- Async results → Voice agent
- Tool suggestions
- Confirmation flows
- Skill compilation

---

## Key Design Decisions

### 1. Why Realtime API for Voice Agent?
- **Low latency**: Critical for natural conversation
- **Streaming**: Continuous audio input/output
- **Interruptions**: User can interrupt agent naturally
- **Image support**: Can send screens as context

### 2. Why Separate Async Agents?
- **Performance**: Don't block voice conversation
- **Scalability**: Can process in parallel
- **Reliability**: Retry logic without user wait
- **Isolation**: Failures don't impact UX

### 3. Why Data Bus?
- **Decoupling**: Agents don't know about each other
- **Replay**: Can reprocess events
- **Debugging**: Single source of truth
- **Future**: Easy to add new consumers

### 4. Why Configurable FPS?
- **Cost optimization**: Send only what's needed
- **Performance**: Reduce processing overhead
- **Flexibility**: Tune per agent requirements
- **Quality**: Balance accuracy vs. cost

---

## Success Criteria

### Phase 1 (Voice Agent + Data Bus)
- [ ] Voice agent conducts task-focused dialogue
- [ ] Screens sent as passive context (not described)
- [ ] Data bus captures all events with timestamps
- [ ] FPS configurable per consumer
- [ ] Stub agents subscribe successfully

### Future Phases
- [ ] Listener detects actions with >90% accuracy
- [ ] Bundler produces actionable descriptions
- [ ] Executor replicates >70% of actions via MCP
- [ ] End-to-end latency < 10 seconds for async path
- [ ] Claude Skills generated and validated

---

## References

- [OpenAI Realtime API Docs](https://platform.openai.com/docs/guides/realtime)
- [Claude Messages API](https://docs.anthropic.com/en/api/messages)
- [MCP Protocol](https://modelcontextprotocol.io/)
- [Agen-Teach README](../README.md)
