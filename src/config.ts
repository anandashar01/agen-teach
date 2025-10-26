/**
 * Configuration for Agen-Teach V2
 *
 * Centralized configuration for all agents and components
 */

import type { Config } from './types.ts';

// Validate required environment variables
const OPENAI_API_KEY = process.env.OPENAI_API_KEY;
if (!OPENAI_API_KEY) {
  throw new Error('OPENAI_API_KEY environment variable is not set');
}

export const CONFIG: Config = {
  // OpenAI Realtime API
  OPENAI_API_KEY,
  MODEL: 'gpt-realtime-mini', // Supports multimodal (text, audio, images)

  // Screen capture settings
  CAPTURE_FPS: 2, // Base capture rate (2 frames per second)
  IMAGE_WIDTH: 960, // Downscale width (pixels)
  IMAGE_QUALITY: 70, // JPEG quality (0-100)

  // Frame change detection
  FRAME_CHANGE_THRESHOLD: 2.0, // Percentage of pixels that must change (0-100)
  FRAME_CHANGE_COOLDOWN_MS: 500, // Minimum time between frame publishes (ms)
  FRAME_CHANGE_DEBUG: true, // Enable debug logging for change detection

  // Periodic snapshots (for voice agent context even when screen static)
  SCREEN_PERIODIC_PUBLISH_INTERVAL_MS: 5000, // Publish periodic snapshot every 5 seconds

  // Voice agent settings
  VOICE_AGENT_FPS: 0.5, // Frames sent to voice agent (every 2 seconds)
  VOICE_AGENT_MAX_FRAMES_IN_CONTEXT: 50, // Max frames in OpenAI context (delete oldest when exceeded)
  VOICE: 'alloy', // Voice selection (alloy, echo, fable, onyx, nova, shimmer)

  // Listener Agent AI settings (sliding window batching)
  LISTENER_MODEL: 'gpt-4.1-nano', // GPT-4.1-nano - fast, cheap, supports tool_choice: required
  LISTENER_FPS: 1.0, // Subscribe to frames at 1 FPS (rate limited)
  LISTENER_BATCH_WINDOW_MS: 8000, // Collect frames from last 8 seconds
  LISTENER_BATCH_INTERVAL_MS: 6000, // Fire batch every 6 seconds (2s overlap)
  LISTENER_CONTEXT_WINDOW_MS: 2000, // ±2s window for dialogue context

  // Other async agents
  BUNDLER_CONTEXT_SECONDS: 5, // Context window before/after action
};

/**
 * Print configuration summary
 */
export function printConfig(): void {
  console.log('⚙️  Configuration:');
  console.log(`   Voice Model: ${CONFIG.MODEL}`);
  console.log(`   Voice: ${CONFIG.VOICE}`);
  console.log(`   Listener Model: ${CONFIG.LISTENER_MODEL}`);
  console.log(`   Screen Capture: ${CONFIG.CAPTURE_FPS} FPS`);
  console.log(`   Frame Change Detection:`);
  console.log(`     - Threshold: ${CONFIG.FRAME_CHANGE_THRESHOLD}%`);
  console.log(`     - Cooldown: ${CONFIG.FRAME_CHANGE_COOLDOWN_MS}ms`);
  console.log(`     - Debug: ${CONFIG.FRAME_CHANGE_DEBUG ? 'ON' : 'OFF'}`);
  console.log(`   Periodic Snapshots: Every ${CONFIG.SCREEN_PERIODIC_PUBLISH_INTERVAL_MS}ms`);
  console.log(`   Voice Agent:`);
  console.log(`     - Frame rate: ${CONFIG.VOICE_AGENT_FPS} FPS`);
  console.log(`     - Max context frames: ${CONFIG.VOICE_AGENT_MAX_FRAMES_IN_CONTEXT}`);
  console.log(`   Listener Agent (sliding window batching):`);
  console.log(`     - Frame rate: ${CONFIG.LISTENER_FPS} FPS`);
  console.log(`     - Batch window: ${CONFIG.LISTENER_BATCH_WINDOW_MS}ms`);
  console.log(`     - Batch interval: ${CONFIG.LISTENER_BATCH_INTERVAL_MS}ms (overlapping)`);
  console.log(`     - Dialogue context: ±${CONFIG.LISTENER_CONTEXT_WINDOW_MS}ms`);
  console.log(`   Image: ${CONFIG.IMAGE_WIDTH}px @ ${CONFIG.IMAGE_QUALITY}% quality\n`);
}
