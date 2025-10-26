/**
 * Event Processor
 *
 * Processes incoming events from OpenAI Realtime API
 */

import { DataBus } from '../data-bus/index.ts';
import { createAudioTranscriptEvent, createVoiceResponseEvent } from '../data-bus/events.ts';
import { AudioOutputHandler } from './audio-output.ts';

/**
 * Response state manager
 */
export class ResponseState {
  private isResponseInProgress = false;
  private responseTimeout: ReturnType<typeof setTimeout> | null = null;
  private currentResponseText = '';

  isInProgress(): boolean {
    return this.isResponseInProgress;
  }

  startResponse(): void {
    this.isResponseInProgress = true;
    this.currentResponseText = '';

    // Safety timeout: Reset flag if response takes too long (10s)
    if (this.responseTimeout) {
      clearTimeout(this.responseTimeout);
    }

    this.responseTimeout = setTimeout(() => {
      if (this.isResponseInProgress) {
        console.warn('⚠️  Response timeout (10s), resetting flag...');
        this.isResponseInProgress = false;
        this.responseTimeout = null;
      }
    }, 10000);
  }

  completeResponse(): void {
    if (this.responseTimeout) {
      clearTimeout(this.responseTimeout);
      this.responseTimeout = null;
    }
    this.isResponseInProgress = false;
  }

  appendText(text: string): void {
    this.currentResponseText += text;
  }

  getCurrentText(): string {
    return this.currentResponseText;
  }
}

/**
 * Pending conversation item tracking
 */
interface PendingItem {
  itemId: string;
  timestamp: number;
}

/**
 * EventProcessor class - handles incoming WebSocket events
 */
export class EventProcessor {
  private responseState = new ResponseState();
  private pendingItems = new Map<string, PendingItem>();

  constructor(
    private bus: DataBus,
    private audioOutput: AudioOutputHandler
  ) {}

  /**
   * Process incoming event from OpenAI Realtime API
   */
  processEvent(event: any): void {
    const { type } = event;

    switch (type) {
      // Session events
      case 'session.created':
        console.log('✅ Session created');
        break;

      case 'session.updated':
        console.log('✅ Session updated');
        break;

      // Response lifecycle
      case 'response.created':
        this.responseState.startResponse();
        break;

      case 'response.output_item.done':
        // Output item done - sometimes this is the final event
        this.responseState.completeResponse();
        break;

      case 'response.done':
        // Response fully complete - also handle this
        this.responseState.completeResponse();
        break;

      // Audio transcript (user speech)
      case 'conversation.item.input_audio_transcription.completed':
        this.handleUserTranscript(event.transcript, event.item_id);
        break;

      case 'conversation.item.input_audio_transcription.failed':
        console.error('❌ Transcription failed for item:', event.item_id, event.error);
        // Clean up pending item
        if (event.item_id) {
          this.pendingItems.delete(event.item_id);
        }
        break;

      // Response text (agent speech text)
      case 'response.text.delta':
        if (event.delta) {
          this.responseState.appendText(event.delta);
          process.stdout.write(event.delta); // Print to console
        }
        break;

      case 'response.text.done':
        const fullText = this.responseState.getCurrentText();
        if (fullText) {
          console.log(); // Newline after response
          this.publishVoiceResponse(fullText, event.item_id);
        }
        break;

      // Response audio (agent speech audio) - NEW for voice-to-voice!
      case 'response.audio.delta':
        if (event.delta) {
          this.audioOutput.playChunk(event.delta);
        }
        break;

      case 'response.audio.done':
        console.log('🔊 Audio response complete');
        // Signal audio output handler to clean up speaker after delay
        this.audioOutput.finishAudio();
        break;

      case 'response.audio_transcript.delta':
        // Audio transcript delta - accumulate the transcript of agent's speech
        if (event.delta) {
          this.responseState.appendText(event.delta);
          process.stdout.write(event.delta); // Print to console
        }
        break;

      case 'response.audio_transcript.done':
        // Audio transcript complete - publish to data bus
        const audioTranscript = this.responseState.getCurrentText();
        if (audioTranscript) {
          console.log(); // Newline after response
          this.publishVoiceResponse(audioTranscript, event.item_id);
        }
        break;

      // Errors
      case 'error':
        console.error('❌ API Error:', event.error);
        // Reset response state on error
        this.responseState.completeResponse();
        break;

      // VAD events - log these to see when speech is detected
      case 'input_audio_buffer.speech_started':
        console.log('🎙️  Speech started (VAD detected user speaking)');
        break;

      case 'input_audio_buffer.speech_stopped':
        console.log('🔇 Speech stopped (VAD detected pause - will trigger response)');
        break;

      case 'input_audio_buffer.committed':
        console.log('📝 Audio committed (transcription will follow)');
        // Note: item_id not available yet - will be in conversation.item.created
        break;

      case 'input_audio_buffer.cleared':
        // Audio buffer cleared
        break;

      // Conversation events
      case 'conversation.item.created':
        // Track user message items to get accurate timestamps
        if (event.item && event.item.role === 'user') {
          const itemId = event.item.id;
          this.pendingItems.set(itemId, {
            itemId,
            timestamp: Date.now(),
          });
          console.log(`📋 User conversation item created: ${itemId}`);
        }
        break;

      case 'conversation.item.deleted':
        // Clean up if a pending item is deleted
        if (event.item_id) {
          this.pendingItems.delete(event.item_id);
        }
        break;

      // Rate limit events
      case 'rate_limits.updated':
        // Could log this for monitoring
        break;

      default:
        // Unknown event type
        if (type && !type.startsWith('response.')) {
          console.log(`📨 Event: ${type}`);
        }
    }
  }

  /**
   * Handle user speech transcript
   */
  private handleUserTranscript(transcript: string, itemId: string): void {
    if (!transcript) return;

    console.log(`\n👤 User: ${transcript}`);

    // Look up the timestamp from when the conversation item was created
    const pendingItem = this.pendingItems.get(itemId);
    const timestamp = pendingItem ? pendingItem.timestamp : Date.now();

    // Clean up the pending item
    if (pendingItem) {
      this.pendingItems.delete(itemId);
    } else {
      console.warn(`⚠️  No pending item found for ${itemId}, using current timestamp`);
    }

    // Publish to data bus with correct timestamp
    const event = createAudioTranscriptEvent({
      text: transcript,
      isFinal: true,
      language: 'en',
    }, timestamp);
    this.bus.publish(event);
  }

  /**
   * Publish voice response to data bus
   */
  private publishVoiceResponse(text: string, responseId: string): void {
    const event = createVoiceResponseEvent({
      text,
      responseId,
    });
    this.bus.publish(event);
  }

  /**
   * Get response state
   */
  getResponseState(): ResponseState {
    return this.responseState;
  }
}
