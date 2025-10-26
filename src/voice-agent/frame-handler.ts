/**
 * Frame Handler
 *
 * Manages screen frame queue for sending to OpenAI Realtime API
 */

import type WebSocket from 'ws';
import type { BusEvent, FramePayload } from '../types.ts';
import type { DataBus } from '../data-bus/index.ts';
import { v4 as uuid } from 'uuid';

/**
 * Helper to send JSON to WebSocket
 */
function sendJson(ws: WebSocket, obj: any): void {
  ws.send(JSON.stringify(obj));
}

/**
 * FrameHandler class - manages frame queue and sending
 */
export class FrameHandler {
  private frameQueue: string[] = [];
  private isSending = false;
  private frameSequence = 0;
  private sentFrameIds: string[] = []; // Track frame IDs sent to OpenAI

  constructor(
    private bus: DataBus,
    private config: { VOICE_AGENT_MAX_FRAMES_IN_CONTEXT: number }
  ) {}

  /**
   * Add a frame to the queue (from data bus subscription)
   */
  addFrame(event: BusEvent<FramePayload>): void {
    this.frameQueue.push(event.payload.image);
  }

  /**
   * Send next frame from queue to API (if available and not in progress)
   * Frames are sent as context only - VAD will handle response triggering
   *
   * @param ws - WebSocket connection
   * @param isResponseInProgress - Whether a response is currently in progress
   * @returns Whether a frame was sent
   */
  async sendNextFrame(ws: WebSocket, isResponseInProgress: boolean): Promise<boolean> {
    // Don't send if:
    // - No frames in queue
    // - Response already in progress
    // - Already sending a frame
    // - WebSocket not open
    if (
      this.frameQueue.length === 0 ||
      isResponseInProgress ||
      this.isSending ||
      ws.readyState !== 1 // WebSocket.OPEN = 1
    ) {
      return false;
    }

    const dataUrl = this.frameQueue.shift()!;
    this.isSending = true;

    try {
      // Generate unique frame ID
      const frameId = `frame_${Date.now()}_${this.frameSequence}`;

      // Send frame as a conversation item (context only) with specific ID
      // No text prompt, just the image for visual context
      sendJson(ws, {
        type: 'conversation.item.create',
        item: {
          id: frameId, // Specify ID so we can delete it later
          type: 'message',
          role: 'user',
          content: [
            {
              type: 'input_image',
              image_url: dataUrl,
            },
          ],
        },
      });

      // NO response.create! Let VAD handle responses based on user speech

      // Track this frame
      this.sentFrameIds.push(frameId);

      // If we've exceeded the max frames, delete the oldest
      if (this.sentFrameIds.length > this.config.VOICE_AGENT_MAX_FRAMES_IN_CONTEXT) {
        const oldestFrameId = this.sentFrameIds.shift()!;

        // Delete oldest frame from OpenAI conversation history
        sendJson(ws, {
          type: 'conversation.item.delete',
          item_id: oldestFrameId,
        });

        console.log(`🗑️  Deleted oldest frame from OpenAI context (${oldestFrameId}), keeping last ${this.config.VOICE_AGENT_MAX_FRAMES_IN_CONTEXT} frames`);
      }

      // Publish event to DataBus so UI knows this frame was sent to OpenAI
      this.frameSequence++;
      this.bus.publish({
        id: `evt-${uuid()}`,
        timestamp: Date.now(),
        source: 'voice',
        type: 'voice_agent_frame',
        payload: {
          image: dataUrl,
          sequence: this.frameSequence,
        },
      });

      return true;
    } catch (error) {
      console.error('❌ Frame send error:', error);
      return false;
    } finally {
      this.isSending = false;
    }
  }

  /**
   * Get number of frames in queue
   */
  getQueueSize(): number {
    return this.frameQueue.length;
  }

  /**
   * Clear the frame queue
   */
  clearQueue(): void {
    this.frameQueue = [];
  }
}
