/**
 * Agen-Teach V2 - Phase 1 Entry Point
 *
 * Main entry point for the multi-agent teaching system
 */

import { DataBus } from './data-bus/index.ts';
import { ScreenCapture } from './screen-capture/index.ts';
import { VoiceAgent } from './voice-agent/index.ts';
import { ListenerAgent } from './agents/listener-ai.ts';
import { BundlerAgentStub } from './agents/bundler-stub.ts';
import { ExecutorAgentStub } from './agents/executor-stub.ts';
import { WebSocketBridge } from './bridge/websocket-server.ts';
import { CONFIG, printConfig } from './config.ts';

async function main() {
  console.log('╔═══════════════════════════════════════╗');
  console.log('║   Agen-Teach V2 - Phase 1               ║');
  console.log('║   Voice Agent + Event Bus             ║');
  console.log('╚═══════════════════════════════════════╝\n');

  printConfig();

  // Create data bus
  const bus = new DataBus();
  console.log('✅ Data bus created\n');

  // Start WebSocket bridge for UI
  const wsBridge = new WebSocketBridge(bus, CONFIG, 8080);
  console.log('🌉 WebSocket bridge started\n');

  // Start screen capture
  const screenCapture = new ScreenCapture(bus, CONFIG);
  await screenCapture.start();

  // Start async agents
  const listener = new ListenerAgent(bus, CONFIG);
  listener.start();

  const bundlerStub = new BundlerAgentStub(bus);
  bundlerStub.start();

  const executorStub = new ExecutorAgentStub(bus);
  executorStub.start();

  console.log();

  // Start voice agent
  const voiceAgent = new VoiceAgent(bus, CONFIG);
  await voiceAgent.start();

  console.log('╔═══════════════════════════════════════╗');
  console.log('║   All systems running!                ║');
  console.log('║   Press Ctrl+C to stop                ║');
  console.log('╚═══════════════════════════════════════╝\n');

  // Graceful shutdown
  let isShuttingDown = false;
  const shutdown = async () => {
    if (isShuttingDown) return;
    isShuttingDown = true;

    console.log('\n\n╔═══════════════════════════════════════╗');
    console.log('║   Shutting down...                    ║');
    console.log('╚═══════════════════════════════════════╝\n');

    await voiceAgent.stop();
    await screenCapture.stop();
    wsBridge.close();

    // Print event statistics
    console.log('\n📊 Event Statistics:');
    const stats = bus.getStats();
    stats.forEach((count, type) => {
      console.log(`   ${type}: ${count}`);
    });

    console.log('\n✅ Goodbye!\n');
    process.exit(0);
  };

  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

// Run main
main().catch((error) => {
  console.error('❌ Fatal error:', error);
  process.exit(1);
});
