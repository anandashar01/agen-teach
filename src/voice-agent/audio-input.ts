/**
 * Audio Input Handler
 *
 * Streams microphone audio to OpenAI Realtime API with buffering
 */

import recorder from 'node-record-lpcm16';
import type WebSocket from 'ws';

const SAMPLE_RATE = 24000; // 24kHz
const AUDIO_CHUNK_MS = 200; // 200ms chunks

/**
 * Helper to send JSON to WebSocket
 */
function sendJson(ws: WebSocket, obj: any): void {
  ws.send(JSON.stringify(obj));
}

/**
 * AudioInputHandler class - manages microphone streaming
 */
export class AudioInputHandler {
  private recording: any = null;
  private audioStream: any = null;
  private audioBuffer = Buffer.alloc(0);
  private targetChunkSize: number;

  constructor() {
    // Calculate target chunk size for 200ms at 24kHz mono 16-bit
    // 24000 samples/sec * 0.2 sec * 2 bytes/sample = 9600 bytes
    this.targetChunkSize = Math.floor((SAMPLE_RATE * AUDIO_CHUNK_MS) / 1000) * 2;
  }

  /**
   * Start streaming microphone audio to WebSocket
   */
  start(ws: WebSocket): void {
    console.log('🎤 Starting microphone stream (24kHz, 16-bit PCM mono)...');

    this.recording = recorder.record({
      sampleRate: SAMPLE_RATE,
      channels: 1, // Mono
      audioType: 'raw', // Raw PCM16
      threshold: 0, // No silence threshold
      silence: '0.0', // No silence detection
    });

    this.audioStream = this.recording.stream();

    // Handle audio data chunks
    this.audioStream.on('data', (chunk: Buffer | string) => {
      if (ws.readyState !== 1) return; // WebSocket.OPEN = 1

      // Convert to Buffer if needed (node-record-lpcm16 may emit strings)
      const bufferChunk = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk, 'binary');

      // Accumulate chunks into buffer
      this.audioBuffer = Buffer.concat([this.audioBuffer, bufferChunk]);

      // Send when we have enough data (200ms chunks)
      while (this.audioBuffer.length >= this.targetChunkSize) {
        const chunkToSend = this.audioBuffer.subarray(0, this.targetChunkSize);
        this.audioBuffer = this.audioBuffer.subarray(this.targetChunkSize);

        const base64Audio = chunkToSend.toString('base64');
        sendJson(ws, {
          type: 'input_audio_buffer.append',
          audio: base64Audio,
        });
      }
    });

    this.audioStream.on('error', (error: Error) => {
      console.error('❌ Microphone error:', error);
    });
  }

  /**
   * Stop streaming microphone audio
   */
  stop(): void {
    if (this.recording) {
      this.recording.stop();
      this.recording = null;
    }

    if (this.audioStream) {
      this.audioStream.destroy();
      this.audioStream = null;
    }

    this.audioBuffer = Buffer.alloc(0);
    console.log('🛑 Microphone stopped');
  }
}
