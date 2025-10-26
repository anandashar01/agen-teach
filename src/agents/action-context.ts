/**
 * Action Context Capture
 *
 * Captures and buffers context (frames + conversation) for workflow steps
 */

import type { BusEvent, FramePayload } from '../types.ts';
import { v4 as uuid } from 'uuid';

interface ConversationItem {
  timestamp: number;
  type: 'user' | 'agent';
  text: string;
}

/**
 * ActionContext class - manages context capture for workflow detection
 */
export class ActionContext {
  private frameBuffer: Array<{ timestamp: number; image: string }> = [];
  private conversationBuffer: ConversationItem[] = [];
  private readonly maxFrames = 20; // Keep last 20 frames
  private readonly conversationWindowMs = 30000; // Keep last 30 seconds

  /**
   * Add a frame to the buffer
   */
  addFrame(event: BusEvent<FramePayload>): void {
    this.frameBuffer.push({
      timestamp: event.timestamp,
      image: event.payload.image,
    });

    // Keep only the last N frames
    if (this.frameBuffer.length > this.maxFrames) {
      this.frameBuffer.shift();
    }
  }

  /**
   * Add a user transcript to conversation buffer
   */
  addUserTranscript(text: string, timestamp: number): void {
    this.conversationBuffer.push({
      timestamp,
      type: 'user',
      text,
    });
    this.cleanupOldConversation();
  }

  /**
   * Add an agent response to conversation buffer
   */
  addAgentResponse(text: string, timestamp: number): void {
    this.conversationBuffer.push({
      timestamp,
      type: 'agent',
      text,
    });
    this.cleanupOldConversation();
  }

  /**
   * Clean up old conversation items
   */
  private cleanupOldConversation(): void {
    const cutoff = Date.now() - this.conversationWindowMs;
    this.conversationBuffer = this.conversationBuffer.filter(
      item => item.timestamp > cutoff
    );
  }

  /**
   * Capture context for a workflow step
   */
  captureContext(stepDescription: string): {
    id: string;
    timestamp: number;
    frames: Array<{ timestamp: number; image: string }>;
    conversation: ConversationItem[];
    stepDescription: string;
    frameCount: number;
    conversationLength: number;
  } {
    const now = Date.now();

    // Get last 5 frames for context (approximately last 5-10 seconds)
    const recentFrames = this.frameBuffer.slice(-5);

    // Get recent conversation (last 10 seconds)
    const recentConversation = this.conversationBuffer.filter(
      item => item.timestamp > now - 10000
    );

    return {
      id: `ctx-${uuid()}`,
      timestamp: now,
      frames: recentFrames,
      conversation: recentConversation,
      stepDescription,
      frameCount: recentFrames.length,
      conversationLength: recentConversation.length,
    };
  }

  /**
   * Clear all buffers
   */
  clear(): void {
    this.frameBuffer = [];
    this.conversationBuffer = [];
  }
}