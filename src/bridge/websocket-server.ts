/**
 * WebSocket Bridge Server
 *
 * Forwards events from the DataBus to connected UI clients via WebSocket
 * and handles incoming messages from clients
 */

import { WebSocketServer, WebSocket } from 'ws';
import { DataBus } from '../data-bus/index.ts';
import type { BusEvent, Config } from '../types.ts';
import { SkillGenerator } from '../services/skill-generator.ts';

export class WebSocketBridge {
  private wss: WebSocketServer;
  private clients: Set<WebSocket> = new Set();
  private eventHistory: BusEvent[] = [];
  private maxHistorySize = 1000; // Increased from 100 to capture more frame history
  private skillGenerator: SkillGenerator;

  constructor(
    private bus: DataBus,
    private config: Config,
    port = 8080
  ) {
    // Create WebSocket server
    this.wss = new WebSocketServer({ port });

    // Initialize skill generator
    this.skillGenerator = new SkillGenerator(config);

    console.log(`🌉 WebSocket bridge listening on ws://localhost:${port}`);

    // Subscribe to transcript events to detect skill generation trigger
    this.bus.subscribe('audio_transcript', async (event: BusEvent) => {
      const text = event.payload.text as string;
      if (text && text.toLowerCase().includes('generate the skill')) {
        console.log('🎯 Detected "generate the skill" trigger in transcript');
        await this.autoGenerateSkill();
      }
    });

    // Handle new client connections
    this.wss.on('connection', (ws: WebSocket) => {
      console.log('📱 UI client connected');
      this.clients.add(ws);

      // Send recent event history to new client
      ws.send(JSON.stringify({
        type: 'history',
        events: this.eventHistory
      }));

      // Handle incoming messages from client
      ws.on('message', async (data: Buffer) => {
        await this.handleClientMessage(ws, data);
      });

      // Handle client disconnection
      ws.on('close', () => {
        console.log('📱 UI client disconnected');
        this.clients.delete(ws);
      });

      ws.on('error', (error) => {
        console.error('WebSocket error:', error);
        this.clients.delete(ws);
      });
    });

    // Subscribe to all DataBus events
    this.subscribeToEvents();
  }

  /**
   * Handle incoming messages from UI clients
   */
  private async handleClientMessage(ws: WebSocket, data: Buffer): Promise<void> {
    try {
      const message = JSON.parse(data.toString());

      console.log('📨 WebSocket message received:', message.type);

      if (message.type === 'generate_skill') {
        console.log('🎯 Received skill generation request');
        console.log(`   Message count: ${message.messages?.length || 0}`);

        // Generate skill using GPT-4.1
        try {
          const skillContent = await this.skillGenerator.generateSkill(message.messages);

          // Send success response back to client
          ws.send(JSON.stringify({
            type: 'skill_generated',
            content: skillContent,
            success: true,
          }));

          console.log('✅ Skill sent to client');
        } catch (error) {
          // Capture detailed error information
          const errorDetails = {
            message: error instanceof Error ? error.message : 'Unknown error',
            stack: error instanceof Error ? error.stack : undefined,
            name: error instanceof Error ? error.name : 'Error',
            // OpenAI specific error details
            status: (error as any)?.status,
            code: (error as any)?.code,
            type: (error as any)?.type,
          };

          // Send detailed error response
          ws.send(JSON.stringify({
            type: 'skill_generated',
            content: '',
            success: false,
            error: errorDetails.message,
            errorDetails: errorDetails,
          }));

          console.error('❌ Failed to generate skill:', error);
          console.error('Error details:', errorDetails);
        }
      }
    } catch (error) {
      console.error('Failed to parse client message:', error);
    }
  }

  /**
   * Auto-generate skill when triggered by voice command
   */
  private async autoGenerateSkill(): Promise<void> {
    try {
      // Collect recent transcript messages from event history
      const transcriptMessages = this.eventHistory
        .filter(event =>
          event.type === 'audio_transcript' ||
          event.type === 'voice_response'
        )
        .slice(-50) // Get last 50 messages
        .map(event => ({
          text: event.payload.text,
          speaker: event.type === 'audio_transcript' ? 'user' : 'agent',
          timestamp: event.timestamp
        }));

      console.log(`📝 Generating skill from ${transcriptMessages.length} transcript messages`);

      // Generate skill
      const skillContent = await this.skillGenerator.generateSkill(transcriptMessages);

      // Publish result through event bus
      this.bus.publish({
        id: `skill-${Date.now()}`,
        timestamp: Date.now(),
        source: 'bridge',
        type: 'skill_generated',
        payload: {
          content: skillContent,
          success: true
        }
      });

      console.log('✅ Skill generated and published to event bus');
    } catch (error) {
      console.error('❌ Failed to auto-generate skill:', error);

      // Publish error through event bus
      this.bus.publish({
        id: `skill-error-${Date.now()}`,
        timestamp: Date.now(),
        source: 'bridge',
        type: 'skill_generated',
        payload: {
          content: '',
          success: false,
          error: error instanceof Error ? error.message : 'Unknown error'
        }
      });
    }
  }

  /**
   * Subscribe to relevant events from the DataBus
   */
  private subscribeToEvents(): void {
    // Subscribe to all events (wildcard)
    this.bus.subscribe('*', (event: BusEvent) => {
      // Add to history
      this.eventHistory.push(event);
      if (this.eventHistory.length > this.maxHistorySize) {
        this.eventHistory.shift();
      }

      // Forward to all connected clients
      const message = JSON.stringify({
        type: 'event',
        data: event
      });

      this.clients.forEach((client) => {
        if (client.readyState === WebSocket.OPEN) {
          client.send(message);
        }
      });
    });

    console.log('✅ WebSocket bridge subscribed to DataBus events');
  }

  /**
   * Close the WebSocket server
   */
  close(): void {
    this.wss.close();
    this.clients.clear();
  }
}