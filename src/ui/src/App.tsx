import React, { useEffect, useState, useRef } from 'react';
import { Panel, PanelGroup, PanelResizeHandle } from 'react-resizable-panels';
import { TranscriptPanel } from './components/TranscriptPanel';
import { ControlPanel } from './components/ControlPanel';
import { ResizeHandles } from './components/ResizeHandles';
import { ImageGallery, type FrameImage } from './components/ImageGallery';
import { WebSocketClient, type BusEvent, type TranscriptMessage } from './lib/websocket';

function App() {
  const [messages, setMessages] = useState<TranscriptMessage[]>([]);
  const [frames, setFrames] = useState<FrameImage[]>([]);
  const [wsClient, setWsClient] = useState<WebSocketClient | null>(null);

  // Connect to WebSocket on mount
  useEffect(() => {
    const client = new WebSocketClient('ws://localhost:8080');

    // Set up raw message handler for skill generation responses
    console.log('🔧 [App] Setting up raw message handler');
    client.setRawMessageHandler((data) => {
      console.log('📥 [App] Raw message handler called with:', data.type);
      if (data.type === 'skill_generated') {
        console.log('✅ [App] Skill generated message received');
        console.log('   Success:', data.success);
        console.log('   __handleSkillGenerated exists:', !!((window as any).__handleSkillGenerated));
        console.log('   __handleSkillError exists:', !!((window as any).__handleSkillError));

        if (data.success && data.content) {
          console.log('   Content length:', data.content.length);
          // Call the global handler set by ControlPanel
          if ((window as any).__handleSkillGenerated) {
            console.log('   Calling __handleSkillGenerated...');
            (window as any).__handleSkillGenerated(data.content);
          } else {
            console.error('   ERROR: __handleSkillGenerated not found!');
          }
        } else if (!data.success) {
          console.error('Skill generation failed:', data.error);
          console.error('Error details:', data.errorDetails);

          // Call the error handler set by ControlPanel
          if ((window as any).__handleSkillError && data.errorDetails) {
            console.log('   Calling __handleSkillError...');
            (window as any).__handleSkillError(data.errorDetails);
          }
        }
      }
    });

    // Subscribe to voice events
    const unsubscribeTranscript = client.subscribe(
      'audio_transcript',
      (event: BusEvent) => {
        const newMessage: TranscriptMessage = {
          text: event.payload.text,
          speaker: 'user',
          timestamp: event.timestamp,
        };
        setMessages((prev) => [...prev, newMessage]);
      }
    );

    const unsubscribeResponse = client.subscribe(
      'voice_response',
      (event: BusEvent) => {
        const newMessage: TranscriptMessage = {
          text: event.payload.text,
          speaker: 'agent',
          timestamp: event.timestamp,
        };
        setMessages((prev) => [...prev, newMessage]);
      }
    );

    const unsubscribeListener = client.subscribe(
      'action_detected',
      (event: BusEvent) => {
        const { step_type, description, target, intent } = event.payload;
        let text = `[${step_type}] ${description}`;
        if (target) text += ` → ${target}`;
        if (intent) text += ` (${intent})`;

        const newMessage: TranscriptMessage = {
          text,
          speaker: 'listener',
          timestamp: event.timestamp,
        };
        setMessages((prev) => [...prev, newMessage]);
      }
    );

    const unsubscribeListenerCheck = client.subscribe(
      'listener_check',
      (event: BusEvent) => {
        const { reason } = event.payload;
        const newMessage: TranscriptMessage = {
          text: `No action detected: ${reason}`,
          speaker: 'listener',
          timestamp: event.timestamp,
        };
        setMessages((prev) => [...prev, newMessage]);
      }
    );

    const unsubscribeExecutor = client.subscribe(
      'execution_result',
      (event: BusEvent) => {
        const { success, toolCalls, error } = event.payload;
        const status = success ? '✓' : '✗';
        let text = `${status} Execution ${success ? 'succeeded' : 'failed'}`;
        if (toolCalls && toolCalls.length > 0) {
          const tool = toolCalls[0].tool;
          text += ` (${tool})`;
        }
        if (error) text += `: ${error}`;

        const newMessage: TranscriptMessage = {
          text,
          speaker: 'executor',
          timestamp: event.timestamp,
        };
        setMessages((prev) => [...prev, newMessage]);
      }
    );

    const unsubscribeFrames = client.subscribe(
      'voice_agent_frame',
      (event: BusEvent) => {
        const frameImage: FrameImage = {
          id: event.id,
          timestamp: event.timestamp,
          image: event.payload.image,
          sequence: event.payload.sequence,
        };
        setFrames((prev) => {
          const updated = [...prev, frameImage];
          // Keep only last 30 frames
          if (updated.length > 30) {
            return updated.slice(-30);
          }
          return updated;
        });
      }
    );

    // Track when skill generation starts (from transcript)
    const unsubscribeTranscriptForSkill = client.subscribe(
      'audio_transcript',
      (event: BusEvent) => {
        const text = event.payload.text as string;
        if (text && text.toLowerCase().includes('generate the skill')) {
          console.log('🎯 Detected skill generation trigger');
          // Notify ControlPanel that generation is starting
          if ((window as any).__onSkillGenerationStart) {
            (window as any).__onSkillGenerationStart();
          }
        }
      }
    );

    // Subscribe to skill generation events
    const unsubscribeSkill = client.subscribe(
      'skill_generated',
      async (event: BusEvent) => {
        console.log('📝 Skill generated event received');
        if (event.payload.success && event.payload.content) {
          // Pass to ControlPanel
          if ((window as any).__onSkillGenerated) {
            (window as any).__onSkillGenerated(event.payload.content);
          }
        } else if (!event.payload.success) {
          // Pass error to ControlPanel
          if ((window as any).__onSkillGenerationError) {
            (window as any).__onSkillGenerationError(event.payload.error || 'Failed to generate skill');
          }
        }
      }
    );

    // Connect to backend
    client.connect();

    // Set the client in state to trigger re-render and pass to children
    setWsClient(client);

    // Cleanup on unmount
    return () => {
      unsubscribeTranscript();
      unsubscribeResponse();
      unsubscribeListener();
      unsubscribeListenerCheck();
      unsubscribeExecutor();
      unsubscribeFrames();
      unsubscribeTranscriptForSkill();
      unsubscribeSkill();
      client.disconnect();
    };
  }, []);

  return (
    <div className="w-full h-full relative">
      {/* Resize handles */}
      <ResizeHandles />

      {/* Drag bar - pill-shaped liquid glass element */}
      <div
        data-tauri-drag-region
        className="absolute top-2 left-1/2 -translate-x-1/2 px-6 py-2 flex items-center justify-center cursor-move z-30 select-none bg-white/15 backdrop-blur-md border border-white/30 rounded-full shadow-lg transition-all duration-200 hover:bg-white/20 hover:shadow-[0_0_16px_rgba(255,255,255,0.15)]"
      >
        {/* Visual drag handle indicator */}
        <div className="w-12 h-1 bg-white/40 rounded-full pointer-events-none" />
      </div>

      {/* Main container */}
      <div className="h-full p-3 pt-8">
        <PanelGroup direction="vertical" className="h-full">
          {/* Top: Control Panel */}
          <Panel defaultSize={25} minSize={15} maxSize={35}>
            <div className="h-full pb-1.5">
              <ControlPanel messages={messages} wsClient={wsClient} />
            </div>
          </Panel>

          {/* Vertical resize handle */}
          <PanelResizeHandle className="resize-handle-vertical" />

          {/* Middle: Image Gallery */}
          <Panel defaultSize={15} minSize={10} maxSize={25}>
            <div className="h-full py-1.5">
              <ImageGallery frames={frames} />
            </div>
          </Panel>

          {/* Vertical resize handle */}
          <PanelResizeHandle className="resize-handle-vertical" />

          {/* Bottom: Feed panel */}
          <Panel defaultSize={60} minSize={40}>
            <div className="h-full pt-1.5">
              <TranscriptPanel messages={messages} />
            </div>
          </Panel>
        </PanelGroup>
      </div>

      {/* Agen-Teach branding */}
      <div className="absolute -top-1 -right-1 text-xs text-text-secondary/50 pointer-events-none">
        Agen-Teach
      </div>
    </div>
  );
}

export default App;