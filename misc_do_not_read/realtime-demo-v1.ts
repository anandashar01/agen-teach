import WebSocket from 'ws';
import screenshot from 'screenshot-desktop';
import sharp from 'sharp';
import recorder from 'node-record-lpcm16';

// ===========================
// Configuration
// ===========================

const OPENAI_API_KEY = process.env.OPENAI_API_KEY;
const MODEL = 'gpt-realtime-mini'; // Supports multimodal (text, audio, images)
const WS_URL = `wss://api.openai.com/v1/realtime?model=${MODEL}`;

// Screen capture settings
const SCREEN_FPS = 1; // ~1 frame per second
const SCREEN_WIDTH = 960; // downscale to this width
const JPEG_QUALITY = 70;

// Audio settings
const USE_AUDIO = true; // Set to false to disable audio
const SAMPLE_RATE = 24000; // 24kHz
const AUDIO_CHUNK_MS = 200; // 200ms chunks

// ===========================
// Global State
// ===========================

let imageQueue: string[] = []; // Queue of base64 data URLs
let isResponseInProgress = false;
let responseTimeout: ReturnType<typeof setTimeout> | null = null; // Track active timeout

// ===========================
// Helper Functions
// ===========================

/**
 * Convert PNG buffer to JPEG and encode as base64 data URL
 */
async function imageToBase64DataUrl(pngBuffer: Buffer): Promise<string> {
  const jpeg = await sharp(pngBuffer)
    .resize(SCREEN_WIDTH, null, { fit: 'inside' })
    .jpeg({ quality: JPEG_QUALITY })
    .toBuffer();

  const base64 = jpeg.toString('base64');
  return `data:image/jpeg;base64,${base64}`;
}

/**
 * Send JSON event to WebSocket
 */
function sendJson(ws: WebSocket, obj: any): void {
  ws.send(JSON.stringify(obj));
}

// ===========================
// Audio Streaming
// ===========================

/**
 * Start microphone recording and stream to WebSocket
 */
function startAudioStream(ws: WebSocket): (() => void) {
  console.log('🎤 Starting microphone stream (24kHz, 16-bit PCM mono)...');

  const recording = recorder.record({
    sampleRate: SAMPLE_RATE,
    channels: 1,
    audioType: 'raw',
    threshold: 0,
    silence: '0.0',
  });

  const audioStream = recording.stream();

  // Buffer to accumulate audio chunks to ~200ms (9600 bytes at 24kHz mono 16-bit)
  const targetChunkSize = Math.floor((SAMPLE_RATE * AUDIO_CHUNK_MS) / 1000) * 2; // 2 bytes per sample
  let audioBuffer = Buffer.alloc(0);

  audioStream.on('data', (chunk: Buffer | string) => {
    if (ws.readyState !== WebSocket.OPEN) return;

    // Convert to Buffer if needed (node-record-lpcm16 may emit strings)
    const bufferChunk = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk, 'binary');

    // Accumulate chunks into buffer
    audioBuffer = Buffer.concat([audioBuffer, bufferChunk]);

    // Send when we have enough data
    while (audioBuffer.length >= targetChunkSize) {
      const chunkToSend = audioBuffer.subarray(0, targetChunkSize);
      audioBuffer = audioBuffer.subarray(targetChunkSize);

      const base64Audio = chunkToSend.toString('base64');
      sendJson(ws, {
        type: 'input_audio_buffer.append',
        audio: base64Audio,
      });
    }
  });

  audioStream.on('error', (err: Error) => {
    console.error('❌ Audio stream error:', err.message);
  });

  // Return cleanup function
  return () => {
    console.log('🛑 Stopping audio stream...');
    recording.stop();
  };
}

// ===========================
// Screen Capture Loop
// ===========================

/**
 * Continuously capture screen at 1 FPS and add to queue
 */
async function screenCaptureLoop(ws: WebSocket): Promise<void> {
  console.log(`📺 Starting screen capture at ~${SCREEN_FPS} FPS...\n`);

  while (ws.readyState === WebSocket.OPEN) {
    try {
      // 1. Capture screen
      const imgBuffer = await screenshot();

      // 2. Convert to JPEG and encode
      const dataUrl = await imageToBase64DataUrl(imgBuffer);

      // 3. Add to queue
      imageQueue.push(dataUrl);
      console.log(`📸 Captured frame (queue: ${imageQueue.length})`);

      // 4. Wait for next frame (~1 FPS)
      await new Promise(resolve => setTimeout(resolve, 1000 / SCREEN_FPS));

    } catch (err) {
      console.error('❌ Screen capture error:', err);
      await new Promise(resolve => setTimeout(resolve, 1000));
    }
  }
}

// ===========================
// Request Loop
// ===========================

/**
 * Send queued images when previous response completes
 */
async function requestLoop(ws: WebSocket): Promise<void> {
  console.log(`🔄 Starting request loop...\n`);

  while (ws.readyState === WebSocket.OPEN) {
    try {
      // Wait if response is in progress
      if (isResponseInProgress) {
        await new Promise(resolve => setTimeout(resolve, 100));
        continue;
      }

      // Check if we have images to send
      if (imageQueue.length === 0) {
        await new Promise(resolve => setTimeout(resolve, 100));
        continue;
      }

      // Get all queued images
      const imagesToSend = [...imageQueue];
      imageQueue = []; // Clear queue

      // Build content with all images
      const content: any[] = [
        { type: 'input_text', text: `Here are ${imagesToSend.length} frame(s) from my screen.` }
      ];

      for (const imageUrl of imagesToSend) {
        content.push({ type: 'input_image', image_url: imageUrl });
      }

      // Send conversation item with batched images
      sendJson(ws, {
        type: 'conversation.item.create',
        item: {
          type: 'message',
          role: 'user',
          content
        }
      });

      console.log(`📤 Sent ${imagesToSend.length} frame(s) to API`);

      // Request response
      isResponseInProgress = true;
      sendJson(ws, {
        type: 'response.create',
        response: {
          modalities: ['text'], // Text-only output
          instructions: 'Describe what you see in these screen frames. Comment on any changes or interesting elements.'
        }
      });

      // Clear any existing timeout and set new one (10 seconds)
      if (responseTimeout) clearTimeout(responseTimeout);
      responseTimeout = setTimeout(() => {
        if (isResponseInProgress) {
          console.warn('⚠️ Response timeout (10s), resetting flag...');
          isResponseInProgress = false;
          responseTimeout = null;
        }
      }, 10000);

    } catch (err) {
      console.error('❌ Request loop error:', err);
      await new Promise(resolve => setTimeout(resolve, 1000));
    }
  }
}

// ===========================
// Event Handling
// ===========================

/**
 * Handle incoming WebSocket messages from OpenAI
 */
function handleMessage(data: WebSocket.Data): void {
  try {
    const event = JSON.parse(data.toString());

    switch (event.type) {
      case 'response.created':
        // Track ANY response creation (ours or voice-triggered)
        isResponseInProgress = true;
        break;

      case 'response.output_item.added':
        // New response item started
        break;

      case 'response.text.delta':
      case 'response.output_text.delta':
        // Text delta from assistant
        process.stdout.write(event.delta || '');
        break;

      case 'response.text.done':
        // Text response completed
        console.log();
        break;

      case 'response.audio.delta':
        // Audio delta (you could play this with a library like 'speaker')
        break;

      case 'response.output_item.done':
      case 'response.done':
      case 'response.completed':
        // Full response completed
        console.log(); // newline
        if (responseTimeout) {
          clearTimeout(responseTimeout);
          responseTimeout = null;
        }
        isResponseInProgress = false; // Ready for next request
        break;

      case 'response.cancelled':
      case 'response.failed':
        // Response was cancelled or failed
        console.warn('⚠️ Response cancelled or failed');
        if (responseTimeout) {
          clearTimeout(responseTimeout);
          responseTimeout = null;
        }
        isResponseInProgress = false; // Reset flag
        break;

      case 'error':
        console.error('❌ Server error:', event.error);
        if (responseTimeout) {
          clearTimeout(responseTimeout);
          responseTimeout = null;
        }
        isResponseInProgress = false; // Reset flag on error
        break;

      case 'session.created':
        console.log('✅ Session created:', event.session.id);
        break;

      case 'session.updated':
        console.log('🔄 Session updated');
        break;

      default:
        // Debug: log all events to see what's happening
        console.log('📨 Event:', event.type);
        break;
    }
  } catch (err) {
    console.error('❌ Failed to parse message:', err);
  }
}

// ===========================
// Main
// ===========================

async function main() {
  console.log('🚀 Agen-Teach Realtime Demo\n');

  // Validate API key
  if (!OPENAI_API_KEY) {
    console.error('❌ Error: OPENAI_API_KEY environment variable is not set');
    console.log('\nUsage:');
    console.log('  export OPENAI_API_KEY=sk-...');
    console.log('  bun run realtime\n');
    process.exit(1);
  }

  console.log('🔌 Connecting to OpenAI Realtime API...');

  // Create WebSocket connection
  const ws = new WebSocket(WS_URL, {
    headers: {
      'Authorization': `Bearer ${OPENAI_API_KEY}`,
      'OpenAI-Beta': 'realtime=v1',
    },
  });

  let stopAudio: (() => void) | null = null;

  // Connection opened
  ws.on('open', () => {
    console.log('✅ Connected to Realtime API\n');

    // Configure session
    sendJson(ws, {
      type: 'session.update',
      session: {
        modalities: ['text'], // Text-only output (no audio generation)
        instructions: 'You will receive image frames of the user\'s screen and audio from the microphone. Briefly describe any important elements on screen and respond to the user\'s questions.',
        input_audio_format: 'pcm16',
        input_audio_transcription: {
          model: 'whisper-1',
        },
        turn_detection: null, // Disable automatic turn detection to prevent auto-responses to voice
      }
    });

    // Start audio streaming if enabled
    if (USE_AUDIO) {
      stopAudio = startAudioStream(ws);
    }

    // Start screen capture loop (captures at 1 FPS)
    screenCaptureLoop(ws).catch(err => {
      console.error('❌ Screen capture loop error:', err);
      ws.close();
    });

    // Start request loop (sends batched images when ready)
    requestLoop(ws).catch(err => {
      console.error('❌ Request loop error:', err);
      ws.close();
    });
  });

  // Handle incoming messages
  ws.on('message', handleMessage);

  // Handle errors
  ws.on('error', (err) => {
    console.error('❌ WebSocket error:', err.message);
  });

  // Handle close
  ws.on('close', () => {
    console.log('\n👋 Connection closed');
    if (stopAudio) stopAudio();
    process.exit(0);
  });

  // Handle Ctrl+C gracefully
  process.on('SIGINT', () => {
    console.log('\n\n🛑 Shutting down...');
    if (stopAudio) stopAudio();
    ws.close();
  });
}

// Run the demo
main().catch(err => {
  console.error('❌ Fatal error:', err);
  process.exit(1);
});
