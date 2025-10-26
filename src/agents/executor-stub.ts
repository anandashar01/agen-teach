/**
 * Executor Agent
 *
 * Bridges TypeScript voice/screen system with Python Executor Agent
 * - Receives action_detected events from Bundler
 * - Sends HTTP POST to Python Executor Agent (port 8000)
 * - Returns execution results
 */

import { DataBus } from '../data-bus/index.ts';
import type { BusEvent, ActionDetectedPayload } from '../types.ts';

const EXECUTOR_API_URL = 'http://localhost:8000';
const USER_ID = 'user_' + Date.now();

export class ExecutorAgentStub {
  private executionCount = 0;
  private sessionCreated = false;

  constructor(private bus: DataBus) {}

  /**
   * Create session with Python Executor Agent
   */
  private async createSession(): Promise<void> {
    if (this.sessionCreated) return;

    try {
      const response = await fetch(`${EXECUTOR_API_URL}/api/session/create`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ user_id: USER_ID }),
      });

      if (response.ok) {
        const data = await response.json();
        console.log(`✅ Session created: ${data.tool_count} tools available`);
        this.sessionCreated = true;
      } else {
        console.error('❌ Failed to create session');
      }
    } catch (error) {
      console.error('❌ Error creating session:', error);
    }
  }

  /**
   * Execute action via Python Executor Agent
   */
  private async executeAction(payload: ActionDetectedPayload): Promise<void> {
    this.executionCount++;

    console.log(
      `\n[Executor] 🔧 Executing workflow step #${this.executionCount}:`
    );
    console.log(`   Description: ${payload.description}`);
    console.log(`   Type: ${payload.step_type}`);
    if (payload.intent) console.log(`   Intent: ${payload.intent}`);

    try {
      const response = await fetch(`${EXECUTOR_API_URL}/api/chat`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          user_id: USER_ID,
          message: payload.description,
          conversation_history: [],
        }),
      });

      if (response.ok) {
        const result = await response.json();
        console.log(`✅ Execution result: ${result.response}`);
        console.log(`   Tool calls: ${result.tool_calls?.length || 0}`);
        
        // TODO: Publish execution_result event to bus for voice feedback
      } else {
        console.error(`❌ Execution failed: ${response.statusText}`);
      }
    } catch (error) {
      console.error('❌ Error executing action:', error);
    }
  }

  /**
   * Start listening for action detected events from Bundler
   */
  start(): void {
    console.log('⚙️  Executor Agent started');
    console.log(`   API URL: ${EXECUTOR_API_URL}`);
    console.log(`   User ID: ${USER_ID}\n`);

    // Create session on startup
    this.createSession();

    // Subscribe to action_detected events from Bundler
    this.bus.subscribe('action_detected', (event: BusEvent<ActionDetectedPayload>) => {
      this.executeAction(event.payload);
    });
  }
}
