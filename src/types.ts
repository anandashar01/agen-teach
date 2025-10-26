/**
 * Shared TypeScript interfaces for Agen-Teach V2
 */

/**
 * Event sources in the system
 */
export type EventSource = 'capture' | 'voice' | 'listener' | 'bundler' | 'executor';

/**
 * Event types in the system
 */
export type EventType =
  | 'frame'
  | 'voice_agent_frame' // Frame sent to OpenAI voice agent
  | 'audio_transcript'
  | 'voice_response'
  | 'action_detected'
  | 'listener_check'
  | 'action_bundled'
  | 'execution_result'
  | 'skill_generation_request'
  | 'skill_generated';

/**
 * Base event structure for all events in the system
 */
export interface BusEvent<T = any> {
  id: string; // evt-{uuid}
  timestamp: number; // Unix timestamp (ms)
  source: EventSource;
  type: EventType;
  payload: T;
}

/**
 * Screen frame payload
 */
export interface FramePayload {
  image: string; // base64 data URL
  width: number;
  height: number;
  sequence: number; // Frame sequence number
  reason?: 'change' | 'periodic' | 'first'; // Why this frame was published
}

/**
 * Audio transcript payload (user speech)
 */
export interface AudioTranscriptPayload {
  text: string;
  isFinal: boolean;
  language?: string;
}

/**
 * Voice response payload (agent speech)
 */
export interface VoiceResponsePayload {
  text: string;
  audio?: string; // base64 audio data (optional)
  responseId: string;
}

/**
 * Action detected payload (from Listener agent)
 */
export interface ActionDetectedPayload {
  step_type: string;
  description: string;
  target?: string;
  intent?: string;
  context: {
    id: string;
    frames: Array<{ timestamp: number; image: string }>;
    frameCount: number;
  };
}

/**
 * Listener check payload (when no action detected)
 */
export interface ListenerCheckPayload {
  reason: string;
  noActionDetected: true;
  frameCount: number;
}

/**
 * Action bundled payload (comprehensive description)
 */
export interface ActionBundledPayload {
  actionId: string;
  description: string;
  timestamp: number;
  context: {
    frames: string[]; // Frame IDs
    transcript: string; // Relevant conversation
  };
}

/**
 * Execution result payload (from Executor agent)
 */
export interface ExecutionResultPayload {
  actionId: string;
  success: boolean;
  toolCalls: Array<{
    tool: string;
    params: any;
    result: any;
  }>;
  error?: string;
}

/**
 * Skill generation request payload
 */
export interface SkillGenerationRequestPayload {
  messages: Array<{
    text: string;
    speaker: 'user' | 'agent' | 'listener' | 'executor';
    timestamp: number;
  }>;
}

/**
 * Skill generated payload
 */
export interface SkillGeneratedPayload {
  content: string;
  success: boolean;
  error?: string;
}

/**
 * Configuration options
 */
export interface Config {
  // OpenAI Realtime API
  OPENAI_API_KEY: string;
  MODEL: string;

  // Screen capture
  CAPTURE_FPS: number;
  IMAGE_WIDTH: number;
  IMAGE_QUALITY: number;

  // Frame change detection
  FRAME_CHANGE_THRESHOLD: number;
  FRAME_CHANGE_COOLDOWN_MS: number;
  FRAME_CHANGE_DEBUG: boolean;

  // Periodic snapshots
  SCREEN_PERIODIC_PUBLISH_INTERVAL_MS: number;

  // Voice agent
  VOICE_AGENT_FPS: number;
  VOICE_AGENT_MAX_FRAMES_IN_CONTEXT: number;
  VOICE: string;

  // Listener Agent AI settings (sliding window batching)
  LISTENER_MODEL: string;
  LISTENER_FPS: number;
  LISTENER_BATCH_WINDOW_MS: number;
  LISTENER_BATCH_INTERVAL_MS: number;
  LISTENER_CONTEXT_WINDOW_MS: number;

  // Other async agents
  BUNDLER_CONTEXT_SECONDS: number;
}
