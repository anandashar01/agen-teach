/**
 * Voice Agent - Main Orchestrator
 *
 * Coordinates all voice agent components for voice-to-voice dialogue
 */

import type WebSocket from 'ws';
import { DataBus } from '../data-bus/index.ts';
import { createConnection, closeConnection } from './connection.ts';
import { AudioInputHandler } from './audio-input.ts';
import { AudioOutputHandler } from './audio-output.ts';
import { FrameHandler } from './frame-handler.ts';
import { EventProcessor } from './event-processor.ts';
import type { Config, BusEvent, FramePayload } from '../types.ts';

export class VoiceAgent {
  private ws: WebSocket | null = null;
  private audioInput: AudioInputHandler;
  private audioOutput: AudioOutputHandler;
  private frameHandler: FrameHandler;
  private eventProcessor: EventProcessor;
  private frameCheckInterval: ReturnType<typeof setInterval> | null = null;

  constructor(
    private bus: DataBus,
    private config: Config
  ) {
    this.audioInput = new AudioInputHandler();
    this.audioOutput = new AudioOutputHandler();
    this.frameHandler = new FrameHandler(this.bus, {
      VOICE_AGENT_MAX_FRAMES_IN_CONTEXT: this.config.VOICE_AGENT_MAX_FRAMES_IN_CONTEXT
    }); // Pass DataBus and config for frame management
    this.eventProcessor = new EventProcessor(this.bus, this.audioOutput);
  }

  /**
   * Start the voice agent
   */
  async start(): Promise<void> {
    console.log('🤖 Starting Voice Agent...\n');

    // Connect to OpenAI Realtime API
    this.ws = await createConnection(this.config, (event) => {
      this.eventProcessor.processEvent(event);
    });

    // Start microphone streaming
    this.audioInput.start(this.ws);

    // Trigger initial greeting (let AI introduce itself)
    setTimeout(() => {
      if (this.ws && this.ws.readyState === 1) {
        this.ws.send(JSON.stringify({
          type: 'response.create',
          response: {
            modalities: ['text', 'audio'],
          },
        }));
      }
    }, 1000); // Small delay to ensure session is ready

    // Subscribe to screen frames from data bus (at VOICE_AGENT_FPS)
    this.bus.subscribe(
      'frame',
      (event: BusEvent<FramePayload>) => {
        this.frameHandler.addFrame(event);
      },
      this.config.VOICE_AGENT_FPS
    );

    // Periodically check if we can send a frame
    this.frameCheckInterval = setInterval(() => {
      if (this.ws) {
        const isResponseInProgress = this.eventProcessor.getResponseState().isInProgress();
        this.frameHandler.sendNextFrame(this.ws, isResponseInProgress);
      }
    }, 100); // Check every 100ms

    console.log('✅ Voice Agent ready\n');
  }

  /**
   * Stop the voice agent
   */
  async stop(): Promise<void> {
    console.log('\n🛑 Stopping Voice Agent...');

    // Stop frame checking
    if (this.frameCheckInterval) {
      clearInterval(this.frameCheckInterval);
      this.frameCheckInterval = null;
    }

    // Stop microphone
    this.audioInput.stop();

    // Close audio output
    this.audioOutput.close();

    // Close WebSocket connection
    if (this.ws) {
      closeConnection(this.ws);
      this.ws = null;
    }

    console.log('✅ Voice Agent stopped');
  }
}
