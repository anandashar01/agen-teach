/**
 * Type definitions for AI-powered Listener Agent
 */

/**
 * Queued frame with metadata
 */
export interface QueuedFrame {
  id: string;
  timestamp: number;
  image: string; // base64 data URL
  sequence: number;
}

/**
 * Tool response for no action taken
 */
export interface NoActionResponse {
  reason: string;
}

/**
 * Single detected action
 */
export interface DetectedAction {
  step_type: string; // click, type, navigate, submit, etc.
  description: string;
  target?: string; // Optional: what was acted upon
  intent?: string; // Optional: why this action was taken
  timestamp_estimate?: string; // Optional: when it happened
}

/**
 * Tool response for action(s) taken
 */
export interface ActionTakenResponse {
  actions: DetectedAction[];
}

/**
 * Dialogue message in context window
 */
export interface DialogueMessage {
  speaker: 'user' | 'agent';
  text: string;
  timestamp: number;
}

/**
 * Previous action summary for context
 */
export interface PreviousAction {
  step_type: string;
  description: string;
  timestamp: number;
}

/**
 * Batch context for processing (change-triggered)
 */
export interface BatchContext {
  triggerTimestamp: number; // When the screen change was detected
  frames: QueuedFrame[]; // Frames in ±2s window
  frameCount: number;
  dialogue: DialogueMessage[]; // Conversation in ±2s window
  previousActions: PreviousAction[]; // All actions detected so far
  processedAt: number;
}

/**
 * Tool definitions for OpenAI API
 */
export const LISTENER_TOOLS = [
  {
    type: 'function' as const,
    function: {
      name: 'no_action_taken',
      description: 'Report that no EXECUTABLE workflow actions were detected. Use this if actions are unclear, vague, or not automatable.',
      parameters: {
        type: 'object',
        properties: {
          reason: {
            type: 'string',
            description: 'Why no executable action was detected (e.g., "No visual changes", "Action too vague to automate", "Missing target details", "Observational only")',
          },
        },
        required: ['reason'],
        additionalProperties: false,
      },
    },
  },
  {
    type: 'function' as const,
    function: {
      name: 'action_taken',
      description: 'Report completed workflow actions that can be EXECUTED/AUTOMATED by an executor agent. Each action will be sent to automation - only report if you have clear execution details.',
      parameters: {
        type: 'object',
        properties: {
          actions: {
            type: 'array',
            description: 'List of EXECUTABLE actions. Each will be automated by executor agent - must have clear targets and steps.',
            items: {
              type: 'object',
              properties: {
                step_type: {
                  type: 'string',
                  description: 'SPECIFIC executable action type (click_button, navigate_url, fill_field, run_command, open_app, save_file, etc.) - NOT vague like "click" or "type"',
                },
                description: {
                  type: 'string',
                  description: 'CLEAR, ACTIONABLE description with concrete steps the executor can follow. Must include specific details (e.g., "Navigate to https://espn.com" not "Navigate somewhere")',
                },
                target: {
                  type: 'string',
                  description: 'SPECIFIC target for execution (exact URL, button text, field name, file path, command string, app name, etc.) - REQUIRED for automation',
                },
                intent: {
                  type: 'string',
                  description: 'WHY this action should be automated - the purpose/goal inferred from dialogue and visual context',
                },
                timestamp_estimate: {
                  type: 'string',
                  description: 'When this action occurred (optional)',
                },
              },
              required: ['step_type', 'description', 'target', 'intent'],
              additionalProperties: false,
            },
            minItems: 1,
          },
        },
        required: ['actions'],
        additionalProperties: false,
      },
    },
  },
];