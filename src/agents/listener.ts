/**
 * Listener Agent
 *
 * Monitors combined event stream (frames + conversation) to detect
 * when user completes workflow actions. Only commits COMPLETED actions,
 * not intermediate states.
 */

import { DataBus } from '../data-bus/index.ts';
import { ActionContext } from './action-context.ts';
import type { BusEvent, Config, FramePayload, AudioTranscriptPayload, VoiceResponsePayload } from '../types.ts';
import { v4 as uuid } from 'uuid';

/**
 * Keywords that indicate a completed action
 */
const COMPLETED_ACTION_KEYWORDS = [
  // Past tense verbs
  'clicked', 'pressed', 'submitted', 'ran', 'executed', 'saved', 'opened',
  'navigated', 'selected', 'typed', 'entered', 'searched', 'loaded',
  'downloaded', 'uploaded', 'deleted', 'created', 'updated', 'closed',
  'launched', 'started', 'stopped', 'finished', 'completed',
  // Result indicators
  'just', 'now shows', 'it shows', 'that opened', 'this loaded',
  'i went to', 'i got', 'it returned', 'it displayed'
];

/**
 * Keywords that indicate incomplete/future actions
 */
const INCOMPLETE_ACTION_KEYWORDS = [
  // Present continuous
  "i'm typing", "i'm clicking", "i'm filling", "i'm writing", "i'm entering",
  // Future tense
  'will', 'going to', 'about to', 'need to', 'want to', 'should',
  // Browsing/exploring
  'looking at', 'hovering', 'scrolling', 'reading', 'checking'
];

export class ListenerAgent {
  private actionContext = new ActionContext();
  private frameCount = 0;
  private transcriptCount = 0;
  private lastUserTranscript = '';
  private lastAgentResponse = '';
  private recentTranscripts: string[] = [];
  private actionCount = 0;

  constructor(
    private bus: DataBus,
    private config: Config
  ) {}

  /**
   * Start listening to the combined event stream
   */
  start(): void {
    console.log('👂 Listener Agent started (monitoring for completed actions)');

    // Subscribe to frames at LISTENER_FPS
    this.bus.subscribe(
      'frame',
      (event: BusEvent<FramePayload>) => {
        this.frameCount++;
        // Add frame to action context for potential capture
        this.actionContext.addFrame(event);
        // Don't log every frame, just track them
      },
      this.config.LISTENER_FPS
    );

    // Subscribe to user audio transcripts (full rate)
    this.bus.subscribe('audio_transcript', (event: BusEvent<AudioTranscriptPayload>) => {
      this.transcriptCount++;
      const transcript = event.payload.text.toLowerCase();

      // Store transcript
      this.lastUserTranscript = transcript;
      this.recentTranscripts.push(transcript);
      if (this.recentTranscripts.length > 5) {
        this.recentTranscripts.shift();
      }

      // Add to action context
      this.actionContext.addUserTranscript(event.payload.text, event.timestamp);

      // Check if this describes a completed action
      this.detectCompletedAction(transcript, 'user_speech');
    });

    // Subscribe to voice agent responses (full rate)
    this.bus.subscribe('voice_response', (event: BusEvent<VoiceResponsePayload>) => {
      this.lastAgentResponse = event.payload.text;

      // Add to action context
      this.actionContext.addAgentResponse(event.payload.text, event.timestamp);
    });

    // Periodically log stats
    setInterval(() => {
      if (this.frameCount > 0 || this.transcriptCount > 0) {
        console.log(
          `[Listener Stats] Frames: ${this.frameCount}, Transcripts: ${this.transcriptCount}, Actions detected: ${this.actionCount}`
        );
      }
    }, 30000); // Every 30 seconds
  }

  /**
   * Detect if the transcript describes a completed action
   */
  private detectCompletedAction(transcript: string, source: 'user_speech' | 'screen_change'): void {
    const lowerTranscript = transcript.toLowerCase();

    // Check for incomplete action keywords (don't trigger)
    const hasIncompleteKeyword = INCOMPLETE_ACTION_KEYWORDS.some(keyword =>
      lowerTranscript.includes(keyword)
    );

    if (hasIncompleteKeyword) {
      // User is describing something in progress or future - don't capture
      return;
    }

    // Check for completed action keywords
    const hasCompletedKeyword = COMPLETED_ACTION_KEYWORDS.some(keyword =>
      lowerTranscript.includes(keyword)
    );

    if (!hasCompletedKeyword) {
      // No clear indication of a completed action
      return;
    }

    // Detected a completed action!
    this.captureWorkflowStep(transcript);
  }

  /**
   * Capture the workflow step and publish event
   */
  private captureWorkflowStep(description: string): void {
    this.actionCount++;

    console.log(`\n[Listener] 🎯 Completed action detected #${this.actionCount}: "${description}"`);

    // Determine action type from description
    const stepType = this.inferActionType(description);

    // Capture context (frames + conversation)
    const context = this.actionContext.captureContext(description);

    // Publish action_detected event to data bus
    this.bus.publish({
      id: `evt-${uuid()}`,
      timestamp: Date.now(),
      source: 'listener',
      type: 'action_detected',
      payload: {
        step_type: stepType,
        description: description,
        target: this.extractTarget(description),
        intent: this.extractIntent(),
        context: {
          id: context.id,
          frames: context.frames,
          conversation: context.conversation,
          frameCount: context.frameCount,
          conversationLength: context.conversationLength,
        },
      },
    });
  }

  /**
   * Infer the action type from the description
   */
  private inferActionType(description: string): string {
    const lower = description.toLowerCase();

    if (lower.includes('click') || lower.includes('press')) return 'click';
    if (lower.includes('type') || lower.includes('enter')) return 'type';
    if (lower.includes('navigate') || lower.includes('went to')) return 'navigate';
    if (lower.includes('submit')) return 'submit';
    if (lower.includes('save')) return 'save';
    if (lower.includes('open') || lower.includes('launch')) return 'open';
    if (lower.includes('search')) return 'search';
    if (lower.includes('select') || lower.includes('chose')) return 'select';
    if (lower.includes('run') || lower.includes('execute')) return 'command';
    if (lower.includes('download')) return 'download';
    if (lower.includes('upload')) return 'upload';

    return 'action'; // Generic action type
  }

  /**
   * Extract the target element/file/component from description
   */
  private extractTarget(description: string): string | undefined {
    // Simple extraction - look for common patterns
    const lower = description.toLowerCase();

    // Look for quoted items
    const quotedMatch = description.match(/"([^"]+)"/);
    if (quotedMatch) return quotedMatch[1];

    // Look for specific UI elements
    if (lower.includes('button')) {
      const buttonMatch = lower.match(/(\w+)\s+button/);
      if (buttonMatch) return `${buttonMatch[1]} button`;
    }

    // Look for file paths
    if (lower.includes('.com') || lower.includes('.org')) {
      const urlMatch = lower.match(/(\w+\.(com|org|net|io))/);
      if (urlMatch) return urlMatch[1];
    }

    return undefined;
  }

  /**
   * Extract intent from recent conversation
   */
  private extractIntent(): string | undefined {
    // Look at recent agent questions to understand context
    if (this.lastAgentResponse.includes('?')) {
      return `In response to: ${this.lastAgentResponse}`;
    }

    return undefined;
  }
}