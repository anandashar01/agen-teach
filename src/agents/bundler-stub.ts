/**
 * Bundler Agent (STUB)
 *
 * This is a placeholder for future phases. In the future, this agent may:
 * - Receive workflow steps with context from Voice Agent
 * - Perform additional analysis on the bundled context
 * - Generate more detailed action descriptions if needed
 * - Create skill definitions from multiple steps
 *
 * For now, it logs received workflow steps with their bundled context.
 */

import { DataBus } from '../data-bus/index.ts';
import type { BusEvent, ActionDetectedPayload } from '../types.ts';

export class BundlerAgentStub {
  private actionCount = 0;

  constructor(private bus: DataBus) {}

  /**
   * Start listening for action detection events
   */
  start(): void {
    console.log('📦 Bundler Agent (stub) started');

    // Subscribe to action_detected events from Voice Agent
    // Note: Context is already bundled by Voice Agent's action-context module
    this.bus.subscribe('action_detected', (event: BusEvent<ActionDetectedPayload>) => {
      this.actionCount++;
      const { description, context } = event.payload;

      console.log(
        `[Bundler] 🎬 Workflow step #${this.actionCount}: "${description}"`
      );
      console.log(
        `           Context already bundled: ${context.frameCount} frames`
      );

      // In the future, this agent might:
      // 1. Perform deeper analysis on the bundled context
      // 2. Correlate multiple steps into skills
      // 3. Generate training data for automation
      // 4. Create compilable skill definitions
    });
  }
}
