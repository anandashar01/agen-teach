/**
 * Event factory functions for creating typed events
 */

import { v4 as uuid } from 'uuid';
import type {
  BusEvent,
  FramePayload,
  AudioTranscriptPayload,
  VoiceResponsePayload,
  ActionDetectedPayload,
  ActionBundledPayload,
  ExecutionResultPayload,
} from '../types.ts';

/**
 * Create a frame event (screen capture)
 */
export function createFrameEvent(payload: FramePayload): BusEvent<FramePayload> {
  return {
    id: `evt-${uuid()}`,
    timestamp: Date.now(),
    source: 'capture',
    type: 'frame',
    payload,
  };
}

/**
 * Create an audio transcript event (user speech)
 */
export function createAudioTranscriptEvent(
  payload: AudioTranscriptPayload,
  timestamp?: number
): BusEvent<AudioTranscriptPayload> {
  return {
    id: `evt-${uuid()}`,
    timestamp: timestamp ?? Date.now(),
    source: 'voice',
    type: 'audio_transcript',
    payload,
  };
}

/**
 * Create a voice response event (agent speech)
 */
export function createVoiceResponseEvent(
  payload: VoiceResponsePayload
): BusEvent<VoiceResponsePayload> {
  return {
    id: `evt-${uuid()}`,
    timestamp: Date.now(),
    source: 'voice',
    type: 'voice_response',
    payload,
  };
}

/**
 * Create an action detected event (from Listener)
 */
export function createActionDetectedEvent(
  payload: ActionDetectedPayload
): BusEvent<ActionDetectedPayload> {
  return {
    id: `evt-${uuid()}`,
    timestamp: Date.now(),
    source: 'listener',
    type: 'action_detected',
    payload,
  };
}

/**
 * Create an action bundled event (comprehensive description)
 */
export function createActionBundledEvent(
  payload: ActionBundledPayload
): BusEvent<ActionBundledPayload> {
  return {
    id: `evt-${uuid()}`,
    timestamp: Date.now(),
    source: 'bundler',
    type: 'action_bundled',
    payload,
  };
}

/**
 * Create an execution result event (from Executor)
 */
export function createExecutionResultEvent(
  payload: ExecutionResultPayload
): BusEvent<ExecutionResultPayload> {
  return {
    id: `evt-${uuid()}`,
    timestamp: Date.now(),
    source: 'executor',
    type: 'execution_result',
    payload,
  };
}
