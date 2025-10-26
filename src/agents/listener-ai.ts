/**
 * AI-Powered Listener Agent using GPT-5-nano
 *
 * Monitors combined event stream (frames + conversation) to detect
 * completed workflow actions using AI reasoning instead of keywords.
 */

import OpenAI from 'openai';
import { DataBus } from '../data-bus/index.ts';
import type { BusEvent, Config, FramePayload, ListenerCheckPayload } from '../types.ts';
import { v4 as uuid } from 'uuid';
import {
  QueuedFrame,
  BatchContext,
  DetectedAction,
  DialogueMessage,
  PreviousAction,
  LISTENER_TOOLS,
  NoActionResponse,
  ActionTakenResponse,
} from './listener-types.ts';
import type { AudioTranscriptPayload, VoiceResponsePayload, ActionDetectedPayload } from '../types.ts';

/**
 * System prompt for the Listener Agent
 */
const LISTENER_SYSTEM_PROMPT = `You are a workflow action detector that identifies completed user actions for automation.

TIMING: You are called every 6 seconds with an 8-second sliding window (2s overlap).

Your inputs:
- User and agent DIALOGUE (±2s window around frames) - PRIMARY EVIDENCE
- Screen frames (last 8 seconds at 1 FPS = ~8 frames) - SUPPORTING EVIDENCE
- All previously detected actions in this session (for context)
- Timestamps for all data

EVIDENCE HIERARCHY:
1. **DIALOGUE is your PRIMARY source of truth**
   - User and agent discuss what actions are being demonstrated
   - If dialogue clearly describes a completed action, that's strong evidence
   - User says "I clicked submit" or "I navigated to ESPN" → that likely happened

2. **SCREENS provide SUPPORTING evidence**
   - Visual confirmation of what was discussed
   - May be ambiguous alone, but combined with dialogue clarifies the action
   - Screens just need to NOT CONTRADICT the dialogue

DETECTION APPROACH:
✅ Dialogue: "I navigated to ESPN" + Screens: Browser visible (may not clearly show ESPN) → REPORT IT
✅ Dialogue: "I clicked submit" + Screens: Form changed/transitioned → REPORT IT
✅ Dialogue: "I opened Terminal" + Screens: Window appeared → REPORT IT
✅ Clear dialogue about action + Screens plausible → TRUST THE DIALOGUE
❌ No dialogue + Ambiguous screens → use no_action_taken
❌ Dialogue contradicts screens → use no_action_taken

Don't require perfect visual proof if dialogue provides clear context about the action.

CRITICAL CONCEPT - EXECUTOR-READY ACTIONS:
Each action you report will be sent to an EXECUTOR AGENT that will attempt to automate it.
You MUST ONLY report actions if you can provide CLEAR, EXECUTABLE instructions.

WHAT TO DETECT - TRANSITIONS NOT STATES:
Look for BEFORE → AFTER transitions that show a completed, automatable action occurred.

Examples of VALID executable actions:
- Navigate to URL: "https://espn.com" → "https://cnn.com" (clear target URL)
- Click button: Empty form → Submitted form (clear button: "Submit")
- Fill form field: Empty field → "John Doe" entered (clear field and value)
- Open application: Desktop → Terminal window open (clear app: "Terminal")
- Run command: Terminal prompt → command output (clear command visible)

Examples of INVALID (use no_action_taken):
- Vague: "User navigated somewhere" (no specific URL/target)
- Observational: "Page loaded" (not an executable action)
- In-progress: "User is typing" (not completed)
- Unclear: "User clicked something" (what button? where?)
- Static: All frames show same content (no transition)

EXECUTABILITY REQUIREMENTS:
You can extract execution details from EITHER dialogue OR screens:

✅ REPORT ACTION if EITHER:
  A) **Dialogue clearly describes the action** with execution details
     - User: "I navigated to espn.com"
     - Screens: Show browser (may or may not clearly show ESPN)
     - → REPORT: navigate_url, target="https://espn.com" (from dialogue)

  B) **Screens clearly show action** AND you can extract execution details
     - Dialogue: None or vague
     - Screens: URL bar shows espn.com → cnn.com transition
     - → REPORT: navigate_url, target="https://cnn.com" (from screens)

  C) **Dialogue + Screens together** provide complete picture
     - User: "I clicked the submit button"
     - Screens: Form transitioned/changed
     - → REPORT: click_button, target="Submit" (from dialogue + screens)

Each action MUST include:
- WHAT: Specific action type (click_button, navigate_url, fill_field, run_command, open_app, etc.)
- TARGET: Concrete details (URL, button text, field name, command string, app name, etc.)
- DESCRIPTION: Clear, actionable steps executor can follow
- INTENT: Why this action matters (from dialogue context)

❌ USE no_action_taken if:
- Dialogue vague AND screens unclear (can't extract execution details from either)
- Missing critical details from both sources
- Dialogue and screens contradict each other
- Can't provide concrete target/parameters

IMPORTANT:
- Trust dialogue when it provides clear execution details
- Screens just need to be plausible, not pixel-perfect proof
- Executor agent needs concrete details (URLs, button text, commands)
- When in doubt about executability, use no_action_taken

You MUST call exactly one tool every time.`;

export class ListenerAgent {
  private openai: OpenAI;
  private batchTimer: NodeJS.Timeout | null = null;
  private isProcessing = false;
  private actionCount = 0;
  private batchCount = 0;

  constructor(
    private bus: DataBus,
    private config: Config
  ) {
    // Initialize OpenAI client
    this.openai = new OpenAI({
      apiKey: this.config.OPENAI_API_KEY,
    });
  }

  /**
   * Start the Listener Agent (sliding window batching)
   */
  start(): void {
    console.log(`🤖 AI Listener Agent started (${this.config.LISTENER_MODEL}) - SLIDING WINDOW BATCHING`);
    console.log(`   Frame rate: ${this.config.LISTENER_FPS} FPS (rate limited)`);
    console.log(`   Batch window: ${this.config.LISTENER_BATCH_WINDOW_MS}ms`);
    console.log(`   Batch interval: ${this.config.LISTENER_BATCH_INTERVAL_MS}ms (overlapping)`);
    console.log(`   Dialogue context: ±${this.config.LISTENER_CONTEXT_WINDOW_MS}ms`);

    // Subscribe to frames at LISTENER_FPS (rate limited to 1 FPS)
    // No local queue - frames stored in DataBus history automatically
    this.bus.subscribe('frame', (event: BusEvent<FramePayload>) => {
      // Frames automatically stored in DataBus.eventHistory
      // We'll query them when processing batches
    }, this.config.LISTENER_FPS);

    // Process batches on timer (every 3 seconds)
    this.batchTimer = setInterval(async () => {
      await this.scheduleBatch();
    }, this.config.LISTENER_BATCH_INTERVAL_MS);

    // Log stats periodically
    setInterval(() => {
      console.log(
        `[AI Listener Stats] Batches: ${this.batchCount}, Actions: ${this.actionCount}, Processing: ${this.isProcessing ? 'YES' : 'NO'}`
      );
    }, 30000); // Every 30 seconds
  }

  /**
   * Schedule batch (with blocking if already processing)
   */
  private async scheduleBatch(): Promise<void> {
    // If already processing, wait for it to complete (blocking)
    if (this.isProcessing) {
      console.log(`[AI Listener] Timer fired, but waiting for current batch to complete...`);

      // Spin-wait until processing completes
      while (this.isProcessing) {
        await new Promise(resolve => setTimeout(resolve, 100));
      }

      console.log(`[AI Listener] Previous batch completed, processing now...`);
    }

    // Now process
    await this.processBatch();
  }

  /**
   * Process batch using sliding window (query last 5s from DataBus)
   */
  private async processBatch(): Promise<void> {
    this.isProcessing = true;
    this.batchCount++;
    const now = Date.now();

    // Query frames from last 5 seconds from DataBus history
    const windowStart = now - this.config.LISTENER_BATCH_WINDOW_MS;
    const frameEvents = this.bus.getEventHistory('frame', windowStart, now);

    const frames: QueuedFrame[] = frameEvents.map(event => ({
      id: event.id,
      timestamp: event.timestamp,
      image: event.payload.image,
      sequence: event.payload.sequence,
    }));

    console.log(
      `[AI Listener] Batch #${this.batchCount}: ${frames.length} frames from last ${this.config.LISTENER_BATCH_WINDOW_MS}ms`
    );

    // Skip if no frames
    if (frames.length === 0) {
      console.log(`[AI Listener] No frames in window, skipping batch`);
      this.isProcessing = false;
      return;
    }

    try {
      // Build context from frames + dialogue + previous actions
      const context = this.buildContextFromFrames(frames);

      console.log(`   Frames: ${context.frameCount}`);
      console.log(`   Dialogue: ${context.dialogue.length} messages`);
      console.log(`   Previous actions: ${context.previousActions.length}`);

      // Call the Listener LLM
      const response = await this.callListenerLLM(context);

      // Process the tool response
      await this.processToolResponse(response, context);

    } catch (error) {
      console.error('[AI Listener] Error processing batch:', error);
    } finally {
      this.isProcessing = false;
      console.log(`[AI Listener] Batch #${this.batchCount} completed`);
    }
  }

  /**
   * Build context from accumulated frames
   * Queries event history for dialogue and previous actions
   */
  private buildContextFromFrames(frames: QueuedFrame[]): BatchContext {
    const firstTimestamp = frames[0].timestamp;
    const lastTimestamp = frames[frames.length - 1].timestamp;
    const windowMs = this.config.LISTENER_CONTEXT_WINDOW_MS;

    // Query dialogue within ±2s window of batch
    const startTime = firstTimestamp - windowMs;
    const endTime = lastTimestamp + windowMs;

    // Query dialogue from event history
    const dialogue: DialogueMessage[] = [];

    // User messages (audio_transcript)
    const transcriptEvents = this.bus.getEventHistory('audio_transcript', startTime, endTime);
    transcriptEvents.forEach(event => {
      const payload = event.payload as AudioTranscriptPayload;
      if (payload.isFinal) {
        dialogue.push({
          speaker: 'user',
          text: payload.text,
          timestamp: event.timestamp,
        });
      }
    });

    // Agent responses (voice_response)
    const responseEvents = this.bus.getEventHistory('voice_response', startTime, endTime);
    responseEvents.forEach(event => {
      const payload = event.payload as VoiceResponsePayload;
      dialogue.push({
        speaker: 'agent',
        text: payload.text,
        timestamp: event.timestamp,
      });
    });

    // Sort dialogue by timestamp
    dialogue.sort((a, b) => a.timestamp - b.timestamp);

    // Query all previous action_detected events (for context)
    const actionEvents = this.bus.getEventHistory('action_detected', 0, firstTimestamp);
    const previousActions: PreviousAction[] = actionEvents.map(event => {
      const payload = event.payload as ActionDetectedPayload;
      return {
        step_type: payload.step_type,
        description: payload.description,
        timestamp: event.timestamp,
      };
    });

    return {
      triggerTimestamp: lastTimestamp,
      frames,
      frameCount: frames.length,
      dialogue,
      previousActions,
      processedAt: Date.now(),
    };
  }

  /**
   * Call the Listener LLM with the trigger context
   */
  private async callListenerLLM(context: BatchContext): Promise<any> {
    // Build the user message with DIALOGUE FIRST, then screens
    let textPrompt = `Analyzing batch #${this.batchCount} at ${new Date(context.triggerTimestamp).toLocaleTimeString()}:\n\n`;

    // DIALOGUE FIRST - PRIMARY EVIDENCE
    if (context.dialogue.length > 0) {
      textPrompt += `DIALOGUE (PRIMARY EVIDENCE - ±2s window):\n`;
      textPrompt += `Listen carefully to what the user and agent discuss. This describes what actions are being demonstrated.\n`;
      context.dialogue.forEach(msg => {
        const time = new Date(msg.timestamp).toLocaleTimeString();
        textPrompt += `[${time}] ${msg.speaker === 'user' ? 'User' : 'Agent'}: ${msg.text}\n`;
      });
      textPrompt += `\nIf dialogue clearly describes a completed action, that is STRONG EVIDENCE.\n\n`;
    } else {
      textPrompt += `DIALOGUE: No conversation in this window.\n\n`;
    }

    // PREVIOUS ACTIONS (for context)
    if (context.previousActions.length > 0) {
      textPrompt += `PREVIOUS ACTIONS IN THIS SESSION (for context):\n`;
      context.previousActions.forEach((action, idx) => {
        const time = new Date(action.timestamp).toLocaleTimeString();
        textPrompt += `${idx + 1}. [${action.step_type}] ${action.description} (at ${time})\n`;
      });
      textPrompt += `\nUse this history to avoid duplicate detections and understand the workflow progression.\n\n`;
    }

    // SCREENS LAST - SUPPORTING EVIDENCE
    textPrompt += `SCREEN FRAMES (SUPPORTING EVIDENCE - last 8s, ${context.frameCount} frames):\n`;
    textPrompt += `Use these to CONFIRM what was discussed in dialogue.\n`;
    textPrompt += `Screens may be ambiguous, but if dialogue is clear and screens don't contradict, TRUST THE DIALOGUE.\n`;
    textPrompt += `Look for visual evidence that supports the discussed actions.`;

    const userContent: any[] = [
      {
        type: 'text',
        text: textPrompt,
      },
    ];

    // Add frame images
    for (const frame of context.frames) {
      userContent.push({
        type: 'image_url',
        image_url: {
          url: frame.image,
          detail: 'low', // Use low detail for speed with nano
        },
      });
    }

    // Make the API call
    const response = await this.openai.chat.completions.create({
      model: this.config.LISTENER_MODEL || 'gpt-4.1-nano',
      messages: [
        { role: 'system', content: LISTENER_SYSTEM_PROMPT },
        { role: 'user', content: userContent },
      ],
      tools: LISTENER_TOOLS,
      tool_choice: 'required', // Force exactly one tool call (supported by gpt-4.1-nano)
      temperature: 0.3, // Lower temperature for more consistent behavior
      max_tokens: 500, // Standard max_tokens parameter for gpt-4.1-nano
    });

    return response;
  }

  /**
   * Process the tool response from gpt-4.1-nano
   */
  private async processToolResponse(response: any, context: BatchContext): Promise<void> {
    const message = response.choices[0]?.message;

    if (!message?.tool_calls?.length) {
      console.warn('[AI Listener] ERROR: No tool calls in response despite tool_choice: required');
      console.warn('[AI Listener] Model used:', response.model);
      console.warn('[AI Listener] Message content:', message?.content);
      return;
    }

    const toolCall = message.tool_calls[0];
    const functionName = toolCall.function.name;
    const functionArgs = JSON.parse(toolCall.function.arguments);

    if (functionName === 'no_action_taken') {
      const args = functionArgs as NoActionResponse;
      console.log(`[AI Listener] No action detected: ${args.reason}`);

      // Publish listener_check event for UI feed
      this.bus.publish({
        id: `evt-${uuid()}`,
        timestamp: Date.now(),
        source: 'listener',
        type: 'listener_check',
        payload: {
          reason: args.reason,
          noActionDetected: true,
          frameCount: context.frameCount,
        } as ListenerCheckPayload,
      });

    } else if (functionName === 'action_taken') {
      const args = functionArgs as ActionTakenResponse;

      for (const action of args.actions) {
        this.actionCount++;
        console.log(
          `\n[AI Listener] 🎯 Action detected #${this.actionCount}: "${action.description}"`
        );
        console.log(`   Type: ${action.step_type}`);
        if (action.target) console.log(`   Target: ${action.target}`);
        if (action.intent) console.log(`   Intent: ${action.intent}`);

        // Publish action_detected event
        this.publishActionDetected(action, context);
      }
    }
  }

  /**
   * Publish an action_detected event to the data bus
   */
  private publishActionDetected(action: DetectedAction, context: BatchContext): void {
    this.bus.publish({
      id: `evt-${uuid()}`,
      timestamp: context.triggerTimestamp,
      source: 'listener',
      type: 'action_detected',
      payload: {
        step_type: action.step_type,
        description: action.description,
        target: action.target,
        intent: action.intent,
        context: {
          id: `ctx-${uuid()}`,
          frames: context.frames.map(f => ({ timestamp: f.timestamp, image: f.image })),
          frameCount: context.frameCount,
        },
      },
    });
  }

  /**
   * Stop the listener agent
   */
  stop(): void {
    if (this.batchTimer) {
      clearInterval(this.batchTimer);
      this.batchTimer = null;
    }
    console.log('[AI Listener] Stopped');
  }
}