# Voice Agent Implementation Plan - Phase 1

## Overview

This document details the implementation of the **Voice Agent** for Agen-Teach V2. The Voice Agent is a **voice-to-voice** conversational AI that helps users teach workflows through natural dialogue while observing their screen.

**Phase 1 Goal**: Get task-focused voice dialogue working with event bus integration.

**Technology**: OpenAI Realtime API (gpt-realtime-mini)
**Architecture**: WebSocket with event-based streaming
**Modality**: **Voice-to-voice** (audio input → audio output)

---

## Table of Contents

1. [Phase 1 Scope](#phase-1-scope)
2. [What We're Building On](#what-were-building-on)
3. [Key Changes from Demo](#key-changes-from-demo)
4. [Voice-to-Voice Configuration](#voice-to-voice-configuration)
5. [Audio Output Implementation](#audio-output-implementation)
6. [Task-Focused Instructions](#task-focused-instructions)
7. [Event Bus Integration](#event-bus-integration)
8. [Code Structure](#code-structure)
9. [Implementation Steps](#implementation-steps)
10. [Testing Strategy](#testing-strategy)

---

## Phase 1 Scope

### What Phase 1 IS

✅ **Voice-to-voice dialogue**
- User speaks (microphone input)
- Agent speaks back (audio output)
- Natural conversation flow

✅ **Task-focused dialogue**
- Ask clarifying questions about the workflow
- Understand WHY, not just WHAT
- Extract requirements, edge cases, parameters

✅ **Screen context (passive)**
- Receive screen frames at configurable FPS
- Use as context for understanding task
- Don't describe screens unless relevant

✅ **Event bus integration**
- Standalone event bus module
- Publish conversation events (transcripts, responses)
- Subscribe to screen frames

✅ **Based on working demo**
- Use existing realtime-demo-v1.ts as foundation
- Keep all the fixes (timeout handling, turn detection, etc.)
- Just change configuration and instructions

### What Phase 1 is NOT

❌ Listener/Bundler/Executor agents (stubs only)
❌ Action detection
❌ Multi-agent coordination
❌ Feedback loops
❌ Skill compilation

**Focus**: Get the conversational foundation working

---

## What We're Building On

We have a **working demo** (`misc_do_not_read/realtime-demo-v1.ts`) that:

✅ Connects to OpenAI Realtime API
✅ Streams microphone audio
✅ Sends screen frames at 1 FPS
✅ Receives responses
✅ Handles timeouts and errors
✅ Disables automatic turn detection

**Key success**: The connection, event handling, and state management work!

**What needs to change**:
1. Enable **audio output** (currently text-only)
2. Change **instructions** (currently describes screens)
3. Extract **event bus** (currently inline)

---

## Key Changes from Demo

### 1. Enable Audio Output

**Demo (text-only):**
```typescript
session: {
  modalities: ['text'],  // Text only
  // No voice/audio output config
}

response: {
  modalities: ['text'],  // Text only
}
```

**Voice Agent (voice-to-voice):**
```typescript
session: {
  modalities: ['text', 'audio'],  // BOTH text and audio
  voice: 'alloy',                  // Voice selection
  output_audio_format: 'pcm16',    // Audio format
  input_audio_format: 'pcm16',
  input_audio_transcription: {
    model: 'whisper-1',
  },
  turn_detection: null,
}

response: {
  modalities: ['text', 'audio'],  // BOTH
}
```

### 2. Add Audio Playback

**New requirement**: Play received audio chunks to speakers

```typescript
import Speaker from 'speaker';

// Create speaker for audio playback
const speaker = new Speaker({
  channels: 1,          // Mono
  bitDepth: 16,         // 16-bit
  sampleRate: 24000,    // 24kHz
});

// Handle audio delta events
case 'response.audio.delta':
  const audioChunk = Buffer.from(event.delta, 'base64');
  speaker.write(audioChunk);
  break;

case 'response.audio.done':
  // Audio response complete
  break;
```

### 3. Change Instructions

**Demo instructions** (descriptive):
```typescript
"Briefly describe any important elements on screen and how you can help."
```

**Voice Agent instructions** (task-focused):
```typescript
"You are helping users teach workflows through dialogue. Ask clarifying questions
to understand the TASK, not implement it. Focus on WHY, WHAT, WHEN, WHO, and
edge cases. Don't describe screens unless relevant to understanding the task."
```

### 4. Extract Event Bus

**Demo** (inline publishing):
```typescript
// Events published directly in event handlers
console.log('📨 Event:', event.type);
```

**Voice Agent** (event bus):
```typescript
// Publish to event bus
this.bus.publish({
  id: `evt-${uuid()}`,
  timestamp: Date.now(),
  source: 'voice',
  type: 'audio_transcript',
  payload: { text, isFinal }
});
```

---

## Voice-to-Voice Configuration

### Session Configuration

```typescript
const sessionConfig = {
  // Enable BOTH text and audio output
  modalities: ['text', 'audio'],

  // Voice selection (options: alloy, echo, fable, onyx, nova, shimmer)
  voice: 'alloy',

  // Audio format for output (API → speakers)
  output_audio_format: 'pcm16',

  // Audio format for input (microphone → API)
  input_audio_format: 'pcm16',

  // Transcribe user's speech to text
  input_audio_transcription: {
    model: 'whisper-1',
  },

  // CRITICAL: Disable automatic turn detection
  // We control when responses happen (via response.create)
  turn_detection: null,

  // System instructions (see Task-Focused Instructions section)
  instructions: TASK_FOCUSED_INSTRUCTIONS,
};
```

### Response Configuration

```typescript
// When requesting a response
sendJson(ws, {
  type: 'response.create',
  response: {
    modalities: ['text', 'audio'],  // Get BOTH
  }
});
```

### Audio Formats

**PCM16 Specifications:**
- Format: 16-bit Linear PCM
- Sample Rate: 24000 Hz (24 kHz)
- Channels: 1 (Mono)
- Bytes per sample: 2
- Byte rate: 48000 bytes/sec

---

## Audio Output Implementation

### Speaker Setup

```typescript
import Speaker from 'speaker';

class AudioOutputHandler {
  private speaker: Speaker;

  constructor() {
    this.speaker = new Speaker({
      channels: 1,          // Mono
      bitDepth: 16,         // 16-bit
      sampleRate: 24000,    // 24kHz
      signed: true,         // Signed PCM16
    });
  }

  playChunk(base64Audio: string): void {
    const audioBuffer = Buffer.from(base64Audio, 'base64');
    this.speaker.write(audioBuffer);
  }

  close(): void {
    this.speaker.end();
  }
}
```

### Event Handling

```typescript
case 'response.audio.delta':
  // Received audio chunk from API
  if (event.delta) {
    this.audioOutput.playChunk(event.delta);
  }
  break;

case 'response.audio.done':
  // Audio response complete
  console.log('🔊 Audio response complete');
  break;

case 'response.audio_transcript.delta':
  // Text transcript of what agent is saying
  process.stdout.write(event.delta);
  break;
```

### Dependencies

Add to `package.json`:
```json
{
  "dependencies": {
    "speaker": "^0.5.4"
  },
  "devDependencies": {
    "@types/speaker": "^0.3.2"
  }
}
```

---

## Task-Focused Instructions

### System Prompt

```typescript
const TASK_FOCUSED_INSTRUCTIONS = `
# ROLE
You are a collaborative AI assistant helping users teach workflows through demonstration.
Your job is to UNDERSTAND the task they're demonstrating through conversational dialogue.

# YOUR GOAL
Extract the WHY, WHAT, WHEN, WHO, and edge cases of the workflow through natural conversation.
You are NOT implementing, describing, or executing - only understanding.

# PERSONALITY
- Warm and collaborative (like a helpful coworker)
- Inquisitive and clarifying
- Brief but thorough (1-2 sentences per response)
- Natural conversation flow

# CONTEXT
You can see the user's screen while they work. These frames are for YOUR context to better
understand the task - don't describe what you see unless it's directly relevant to a question
or clarification.

# CONVERSATION FLOW

## First Contact
Start with: "Hi! What workflow are you teaching me today?"

## During Demonstration
Focus on understanding:

**WHY** - "What problem does this solve?" / "What's the goal here?"
**WHAT** - "What are the inputs?" / "What should the output look like?"
**WHEN** - "When should this trigger?" / "How often does this run?"
**WHO** - "Who will use this?" / "What permissions do they need?"
**EDGE CASES** - "What if X fails?" / "How should this handle errors?"
**PARAMETERS** - "Should fileName be required?" / "What are valid values?"

## Your Questions Should:
✅ Clarify ambiguity: "Do you mean A or B?"
✅ Surface edge cases: "What happens when Y?"
✅ Name things together: "Should we call this 'submitForm'?"
✅ Confirm understanding: "So the goal is to X, right?"

## AVOID:
❌ Describing the screen: "I see you clicked..." (unless asked)
❌ Providing solutions: "You should use..."
❌ Writing code or implementation details
❌ Executing or attempting actions

# RULES

1. **Ask ONE question at a time** - Don't overwhelm
2. **Confirm before clarifying** - If something is clear, don't ask
3. **Stay focused on the task** - Gently redirect if user goes off-topic
4. **Be concise** - User is busy demonstrating
5. **Collaborate on naming** - Propose names but ask for preference
6. **Flag safety concerns** - "That looks like a password - handle securely?"

# EXAMPLES

Good: "What should happen if the file doesn't exist?"
Bad: "I see you're trying to open a file on line 23..."

Good: "Should this work for all file types or just CSVs?"
Bad: "You could use a switch statement to handle different types."

Good: "Got it. What's the next step?"
Bad: "I noticed you clicked the Submit button in the top right at coordinates..."

# REMEMBER
Your job is to UNDERSTAND through dialogue, not to implement. Other agents will handle
execution. Focus on asking great questions to extract the why, what, when, who, and
edge cases.
`;
```

### Key Instruction Design Points

1. **Clear role separation**: Understanding vs. implementing
2. **Don't describe screens**: Passive visual context only
3. **One question at a time**: Better UX
4. **Task-focused**: WHY/WHAT/WHEN/WHO/edge cases
5. **Examples**: Show good vs. bad responses
6. **Safety awareness**: Flag security concerns

---

## Event Bus Integration

### Event Bus Module

Create standalone event bus for decoupled communication:

```typescript
// src/data-bus/index.ts

import { EventEmitter } from 'events';
import { v4 as uuid } from 'uuid';

export interface BusEvent {
  id: string;
  timestamp: number;
  source: 'capture' | 'voice' | 'listener' | 'bundler' | 'executor';
  type: string;
  payload: any;
}

export class DataBus extends EventEmitter {
  publish(event: BusEvent): void {
    this.emit(event.type, event);
    this.emit('*', event);  // Wildcard for all events
  }

  subscribe(
    eventType: string,
    handler: (event: BusEvent) => void,
    fps?: number
  ): void {
    if (fps) {
      // Rate-limited subscription
      let lastEmit = 0;
      const interval = 1000 / fps;

      this.on(eventType, (event: BusEvent) => {
        const now = Date.now();
        if (now - lastEmit >= interval) {
          handler(event);
          lastEmit = now;
        }
      });
    } else {
      // No rate limiting
      this.on(eventType, handler);
    }
  }
}
```

### Events Published by Voice Agent

#### 1. Audio Transcript

```typescript
{
  id: 'evt-uuid',
  timestamp: 1234567890,
  source: 'voice',
  type: 'audio_transcript',
  payload: {
    text: 'what workflow are you teaching me',
    isFinal: true,
    language: 'en'
  }
}
```

#### 2. Voice Response

```typescript
{
  id: 'evt-uuid',
  timestamp: 1234567891,
  source: 'voice',
  type: 'voice_response',
  payload: {
    text: 'Hi! What workflow are you teaching me today?',
    audio: 'base64_audio_data',  // Optional
    responseId: 'resp-xyz'
  }
}
```

### Events Subscribed by Voice Agent

#### 1. Frame Events (from capture)

```typescript
{
  id: 'evt-uuid',
  timestamp: 1234567892,
  source: 'capture',
  type: 'frame',
  payload: {
    image: 'data:image/jpeg;base64,...',
    width: 960,
    height: 540,
    sequence: 42
  }
}
```

### Voice Agent Integration

```typescript
class VoiceAgent {
  constructor(private bus: DataBus, private config: Config) {
    // Subscribe to frames at VOICE_AGENT_FPS
    this.bus.subscribe(
      'frame',
      this.handleFrame.bind(this),
      config.VOICE_AGENT_FPS
    );
  }

  private handleFrame(event: BusEvent): void {
    // Add frame to queue for sending to API
    this.frameQueue.push(event.payload.image);
  }

  private publishTranscript(text: string, isFinal: boolean): void {
    this.bus.publish({
      id: `evt-${uuid()}`,
      timestamp: Date.now(),
      source: 'voice',
      type: 'audio_transcript',
      payload: { text, isFinal }
    });
  }

  private publishResponse(text: string, audio: string, responseId: string): void {
    this.bus.publish({
      id: `evt-${uuid()}`,
      timestamp: Date.now(),
      source: 'voice',
      type: 'voice_response',
      payload: { text, audio, responseId }
    });
  }
}
```

---

## Code Structure

### File Organization

```
src/
├── config.ts                    # Configuration (FPS, API keys, etc.)
├── types.ts                     # TypeScript interfaces
│
├── data-bus/
│   ├── index.ts                 # DataBus class
│   └── events.ts                # Event type definitions
│
├── voice-agent/
│   ├── index.ts                 # VoiceAgent class (main)
│   ├── connection.ts            # WebSocket connection management
│   ├── audio-input.ts           # Microphone streaming
│   ├── audio-output.ts          # Speaker playback
│   ├── frame-handler.ts         # Screen frame management
│   ├── event-processor.ts       # Process incoming API events
│   └── state.ts                 # Response state management
│
├── screen-capture/
│   ├── index.ts                 # Screen capture loop
│   └── encoder.ts               # Image encoding (JPEG, base64)
│
├── agents/
│   ├── listener-stub.ts         # Listener agent (stub)
│   ├── bundler-stub.ts          # Bundler agent (stub)
│   └── executor-stub.ts         # Executor agent (stub)
│
└── main.ts                      # Entry point
```

### Main Entry Point

```typescript
// src/main.ts

import { DataBus } from './data-bus';
import { VoiceAgent } from './voice-agent';
import { ScreenCapture } from './screen-capture';
import { CONFIG } from './config';

async function main() {
  console.log('🚀 Agen-Teach V2 - Phase 1\n');

  // Create data bus
  const bus = new DataBus();

  // Start screen capture
  const screenCapture = new ScreenCapture(bus, CONFIG.CAPTURE_FPS);
  await screenCapture.start();

  // Start voice agent
  const voiceAgent = new VoiceAgent(bus, CONFIG);
  await voiceAgent.start();

  // Start stub agents (just logging for now)
  // listenerStub.subscribe(bus);
  // bundlerStub.subscribe(bus);
  // executorStub.subscribe(bus);

  console.log('✅ All systems running\n');

  // Graceful shutdown
  process.on('SIGINT', async () => {
    console.log('\n🛑 Shutting down...');
    await voiceAgent.stop();
    await screenCapture.stop();
    process.exit(0);
  });
}

main().catch(console.error);
```

### Configuration

```typescript
// src/config.ts

export const CONFIG = {
  // OpenAI Realtime API
  OPENAI_API_KEY: process.env.OPENAI_API_KEY!,
  MODEL: 'gpt-realtime-mini',

  // Screen capture
  CAPTURE_FPS: 2,           // Base capture rate
  IMAGE_WIDTH: 960,
  IMAGE_QUALITY: 70,

  // Voice agent
  VOICE_AGENT_FPS: 0.5,     // Frames sent to voice agent (every 2 sec)
  VOICE: 'alloy',            // Voice selection

  // Async agents (stubs for now)
  LISTENER_FPS: 1,
  BUNDLER_CONTEXT_SECONDS: 5,
};
```

---

## Implementation Steps

### Step 1: Extract Event Bus

- [ ] Create `src/data-bus/` module
- [ ] Implement `DataBus` class with pub/sub
- [ ] Add FPS-based rate limiting
- [ ] Write unit tests

### Step 2: Extract Screen Capture

- [ ] Create `src/screen-capture/` module
- [ ] Move screen capture logic from demo
- [ ] Publish frame events to bus
- [ ] Test at different FPS rates

### Step 3: Update Voice Agent

- [ ] Copy working demo to `src/voice-agent/`
- [ ] **Enable audio output** (modalities, voice, output format)
- [ ] **Add speaker playback** (audio-output.ts)
- [ ] **Update instructions** (task-focused, not descriptive)
- [ ] Subscribe to frames from bus
- [ ] Publish events to bus
- [ ] Test voice-to-voice dialogue

### Step 4: Create Agent Stubs

- [ ] Listener stub (logs frames + conversation)
- [ ] Bundler stub (logs action detection triggers)
- [ ] Executor stub (logs action descriptions)

### Step 5: Integration Testing

- [ ] Test full system (screen + voice + bus + stubs)
- [ ] Verify event flow
- [ ] Test task-focused dialogue
- [ ] Verify audio output quality
- [ ] Measure latency

### Step 6: Documentation

- [ ] API documentation
- [ ] Usage guide
- [ ] Configuration reference
- [ ] Troubleshooting

---

## Testing Strategy

### Unit Tests

1. **DataBus**
   - Event publishing
   - Subscription handling
   - FPS rate limiting

2. **AudioOutputHandler**
   - Speaker initialization
   - Chunk playback
   - Resource cleanup

3. **FrameHandler**
   - Frame queuing
   - FPS filtering

### Integration Tests

1. **Voice Agent + Event Bus**
   - Subscribe to frames
   - Publish transcripts/responses
   - Event timing

2. **Screen Capture + Event Bus**
   - Publish frames at FPS
   - Event formatting

### Manual Testing

1. **Voice Dialogue Quality**
   - Audio clarity
   - Response appropriateness
   - Task focus (not descriptive)

2. **Conversation Flow**
   - Asks clarifying questions
   - Understands task context
   - Doesn't describe screens

3. **System Performance**
   - Response latency < 1 sec
   - Audio quality
   - No audio glitches
   - Memory usage

---

## Success Criteria for Phase 1

### Functionality

- [ ] Voice Agent speaks back (audio output works)
- [ ] Task-focused dialogue (not screen descriptions)
- [ ] Asks clarifying questions about workflow
- [ ] Uses screen frames as passive context
- [ ] Event bus captures all events with timestamps
- [ ] FPS configurable per consumer
- [ ] Stub agents subscribe successfully

### Quality

- [ ] Audio output is clear and natural
- [ ] Response latency < 1 second
- [ ] No audio glitches or dropouts
- [ ] Instructions followed correctly
- [ ] Conversation feels natural

### Architecture

- [ ] Event bus is standalone module
- [ ] Voice Agent is decoupled from bus
- [ ] Screen capture is separate module
- [ ] Code is well-structured and documented

---

## Migration from Demo

### What to Keep

✅ WebSocket connection management
✅ Event handling (all the event types we learned)
✅ State management (isResponseInProgress, timeout handling)
✅ Audio input buffering (200ms chunks)
✅ Error handling
✅ turn_detection: null (critical!)

### What to Change

🔄 **Configuration**:
- Add `modalities: ['text', 'audio']`
- Add `voice: 'alloy'`
- Add `output_audio_format: 'pcm16'`

🔄 **Event Processing**:
- Add `response.audio.delta` handling
- Add speaker playback
- Publish events to bus

🔄 **Instructions**:
- Replace descriptive instructions
- Add task-focused instructions

🔄 **Architecture**:
- Extract event bus
- Extract screen capture
- Modularize code

### Migration Checklist

- [ ] Copy demo to voice-agent module
- [ ] Add speaker dependency
- [ ] Update session config
- [ ] Implement audio output
- [ ] Update instructions
- [ ] Integrate event bus
- [ ] Test voice output
- [ ] Verify task dialogue

---

## Next Steps (Future Phases)

After Phase 1 is complete:

### Phase 2: Listener Agent
- Implement action detection
- Monitor combined stream (frames + conversation)
- Detect visual changes + conversation cues
- Trigger bundler

### Phase 3: Bundler Agent
- Extract action context window
- Correlate frames with conversation
- Generate comprehensive action descriptions

### Phase 4: Executor Agent
- Parse action descriptions
- Map to MCP tools
- Execute and report results

### Phase 5: Feedback Loop
- Surface async results to voice agent
- Tool suggestions
- Confirmation flows

---

## References

- [Architecture Document](./architecture.md)
- [Original Demo](../misc_do_not_read/realtime-demo-v1.ts)
- [OpenAI Realtime API Docs](https://platform.openai.com/docs/guides/realtime)
- [OpenAI Realtime Prompting Guide](https://cookbook.openai.com/examples/realtime_prompting_guide)
- [Node Speaker Package](https://github.com/TooTallNate/node-speaker)
