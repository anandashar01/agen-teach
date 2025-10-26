/**
 * WebSocket Connection Manager
 *
 * Manages connection to OpenAI Realtime API
 */

import WebSocket from 'ws';
import { TASK_FOCUSED_INSTRUCTIONS } from './instructions.ts';
import type { Config } from '../types.ts';

/**
 * Helper to send JSON to WebSocket
 */
function sendJson(ws: WebSocket, obj: any): void {
  ws.send(JSON.stringify(obj));
}

/**
 * Create WebSocket connection to OpenAI Realtime API
 */
export function createConnection(
  config: Config,
  onMessage: (event: any) => void
): Promise<WebSocket> {
  return new Promise((resolve, reject) => {
    const wsUrl = `wss://api.openai.com/v1/realtime?model=${config.MODEL}`;

    const ws = new WebSocket(wsUrl, {
      headers: {
        Authorization: `Bearer ${config.OPENAI_API_KEY}`,
        'OpenAI-Beta': 'realtime=v1',
      },
      // Bypass TLS certificate validation
      rejectUnauthorized: false,
    });

    ws.on('open', () => {
      console.log('🔌 Connected to OpenAI Realtime API');

      // Configure session for voice-to-voice
      sendJson(ws, {
        type: 'session.update',
        session: {
          // Enable BOTH text and audio output (voice-to-voice!)
          modalities: ['text', 'audio'],

          // Voice selection
          voice: config.VOICE,

          // Audio formats
          output_audio_format: 'pcm16', // Audio output
          input_audio_format: 'pcm16', // Audio input

          // Transcribe user's speech
          input_audio_transcription: {
            model: 'whisper-1',
          },

          // Enable Server VAD for natural conversation flow
          // AI will automatically respond when user pauses speaking
          turn_detection: {
            type: 'server_vad',
            threshold: 0.7,              // Sensitivity (0-1)
            prefix_padding_ms: 300,      // Min speech duration to start
            silence_duration_ms: 500,    // Pause duration before responding
            create_response: true,       // Auto-create response after speech
          },

          // Task-focused instructions (understand, don't describe)
          instructions: TASK_FOCUSED_INSTRUCTIONS,
        },
      });

      resolve(ws);
    });

    ws.on('message', (data: WebSocket.Data) => {
      try {
        const event = JSON.parse(data.toString());
        onMessage(event);
      } catch (error) {
        console.error('❌ Failed to parse message:', error);
      }
    });

    ws.on('error', (error: Error) => {
      console.error('❌ WebSocket error:', error);
      reject(error);
    });

    ws.on('close', () => {
      console.log('🔌 Disconnected from OpenAI Realtime API');
    });
  });
}

/**
 * Close WebSocket connection gracefully
 */
export function closeConnection(ws: WebSocket): void {
  if (ws.readyState === WebSocket.OPEN || ws.readyState === WebSocket.CONNECTING) {
    ws.close();
  }
}
