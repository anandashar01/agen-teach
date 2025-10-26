import React, { useState, useEffect } from 'react';
import { Command, type Child } from '@tauri-apps/plugin-shell';
import { Toast } from './Toast';
import type { TranscriptMessage, WebSocketClient } from '../lib/websocket';

interface ControlPanelProps {
  messages: TranscriptMessage[];
  wsClient: WebSocketClient | null;
  onSkillGenerated?: (content: string) => void;
  onSkillError?: (errorDetails: ErrorDetails) => void;
}

interface ErrorDetails {
  message: string;
  stack?: string;
  name?: string;
  status?: number;
  code?: string;
  type?: string;
}

export const ControlPanel: React.FC<ControlPanelProps> = ({ messages, wsClient, onSkillGenerated, onSkillError }) => {
  const [isSessionActive, setIsSessionActive] = useState(false);
  const [sessionChild, setSessionChild] = useState<Child | null>(null);
  const [isGenerating, setIsGenerating] = useState(false);
  const [showToast, setShowToast] = useState(false);
  const [errorDetails, setErrorDetails] = useState<ErrorDetails | null>(null);
  const [buttonState, setButtonState] = useState<'idle' | 'generating' | 'ready'>('idle');
  const [skillContent, setSkillContent] = useState<string | null>(null);

  // Set up window handlers for skill generation events
  useEffect(() => {
    console.log('🎛️ [ControlPanel] Setting up skill generation handlers');

    // Handler for when generation starts
    (window as any).__onSkillGenerationStart = () => {
      console.log('🚀 [ControlPanel] Skill generation started');
      setButtonState('generating');
      setIsGenerating(true);
      setErrorDetails(null);
    };

    // Handler for when generation completes successfully
    (window as any).__onSkillGenerated = (content: string) => {
      console.log('✅ [ControlPanel] Skill generation completed');
      setSkillContent(content);
      setButtonState('ready');
      setIsGenerating(false);
    };

    // Handler for when generation fails
    (window as any).__onSkillGenerationError = (error: string) => {
      console.log('❌ [ControlPanel] Skill generation failed:', error);
      setButtonState('idle');
      setIsGenerating(false);
      setErrorDetails({
        message: error,
        name: 'GenerationError'
      });
    };

    console.log('   ✅ Skill generation handlers set');
  }, []);

  const handleSkillButtonClick = async () => {
    if (buttonState === 'ready' && skillContent) {
      // Copy skill to clipboard
      try {
        await navigator.clipboard.writeText(skillContent);
        console.log('📋 Skill copied to clipboard');

        // Show success feedback
        setShowToast(true);

        // Reset button state after a delay
        setTimeout(() => {
          setButtonState('idle');
          setSkillContent(null);
        }, 2000);
      } catch (error) {
        console.error('Failed to copy to clipboard:', error);
        setErrorDetails({
          message: 'Failed to copy to clipboard. Please try again.',
          name: 'ClipboardError',
        });
      }
    } else if (buttonState === 'idle') {
      // Show hint to use voice command
      console.log('💡 Say "Generate the skill" to create a skill');
    }
  };

  const toggleSession = async () => {
    if (isSessionActive && sessionChild) {
      // Stop session
      try {
        console.log('Stopping session (PID:', sessionChild.pid, ')');
        await sessionChild.kill();

        // Fallback: kill any remaining bun processes running main.ts
        try {
          const cleanup = Command.create('pkill-bun', ['-f', 'bun.*main.ts']);
          await cleanup.execute();
          console.log('Cleanup: killed any orphaned processes');
        } catch (cleanupError) {
          // Ignore errors (process might already be dead)
          console.log('Cleanup completed (no orphaned processes found)');
        }

        setSessionChild(null);
        setIsSessionActive(false);
        console.log('Session stopped');
      } catch (error) {
        console.error('Failed to stop session:', error);
      }
    } else {
      // Start session
      try {
        console.log('Starting session...');
        const command = Command.create('bun-start', ['run', 'start'], {
          cwd: '../../',
        });
        const child = await command.spawn();
        console.log('Session started (PID:', child.pid, ')');
        setSessionChild(child);
        setIsSessionActive(true);
      } catch (error) {
        console.error('Failed to start session:', error);
      }
    }
  };

  return (
    <div className="glass-panel p-4 h-full flex flex-col bg-[rgba(139,92,246,0.12)]">
      {/* Header */}
      <div className="flex items-center justify-between border-b border-panel-border pb-2 mb-3">
        <h3 className="text-sm font-semibold text-text-primary text-shadow-glass">
          Control Panel
        </h3>

        {/* Buttons in header */}
        <div className="flex items-center gap-2">
          <button
            className={`px-4 py-1.5 rounded-lg border text-text-primary text-xs font-medium text-shadow-glass transition-all duration-200 active:scale-95 ${
              isSessionActive
                ? 'bg-red-500/20 border-red-500/50 hover:bg-red-500/30 hover:border-red-500/70 hover:shadow-[0_0_12px_rgba(239,68,68,0.3)]'
                : 'bg-accent-purple/20 border-accent-purple/50 hover:bg-accent-purple/30 hover:border-accent-purple/70 hover:shadow-[0_0_12px_rgba(139,92,246,0.3)]'
            }`}
            onClick={toggleSession}
          >
            {isSessionActive ? 'Stop Session' : 'Start Session'}
          </button>

          <button
            className={`px-4 py-1.5 rounded-lg text-text-primary text-xs font-medium text-shadow-glass transition-all duration-200 active:scale-95 ${
              buttonState === 'generating'
                ? 'bg-amber-500/20 border border-amber-500/50 cursor-wait'
                : buttonState === 'ready'
                ? 'bg-accent-green/20 border border-accent-green/50 hover:bg-accent-green/30 hover:border-accent-green/70 hover:shadow-[0_0_12px_rgba(16,185,129,0.3)]'
                : 'bg-accent-blue/20 border border-accent-blue/50 hover:bg-accent-blue/30 hover:border-accent-blue/70 hover:shadow-[0_0_12px_rgba(59,130,246,0.3)]'
            }`}
            onClick={handleSkillButtonClick}
            disabled={buttonState === 'generating'}
          >
            <span className="flex items-center gap-1">
              {buttonState === 'generating' && (
                <span className="inline-block w-3 h-3 border-2 border-amber-500 border-t-transparent rounded-full animate-spin"></span>
              )}
              {buttonState === 'idle' && 'Generate Skill'}
              {buttonState === 'generating' && 'Generating...'}
              {buttonState === 'ready' && '📋 Copy Skill'}
            </span>
          </button>
        </div>
      </div>

      {/* Main content area */}
      <div className="flex-1 overflow-y-auto custom-scrollbar">
        {/* Error Display */}
        {errorDetails && (
          <div className="bg-red-500/20 border border-red-500/50 rounded-lg p-3 mb-3">
            <div className="flex items-start justify-between mb-2">
              <h4 className="text-sm font-semibold text-red-400">Skill Generation Error</h4>
              <button
                onClick={() => setErrorDetails(null)}
                className="text-red-400 hover:text-red-300 text-xs"
              >
                ✕
              </button>
            </div>

            <div className="space-y-2 text-xs text-text-primary">
              <div>
                <span className="font-semibold">Message:</span>
                <p className="mt-1 font-mono bg-black/30 p-2 rounded">{errorDetails.message}</p>
              </div>

              {errorDetails.status && (
                <div>
                  <span className="font-semibold">Status:</span> {errorDetails.status}
                </div>
              )}

              {errorDetails.code && (
                <div>
                  <span className="font-semibold">Code:</span> {errorDetails.code}
                </div>
              )}

              {errorDetails.type && (
                <div>
                  <span className="font-semibold">Type:</span> {errorDetails.type}
                </div>
              )}

              {errorDetails.stack && (
                <details className="mt-2">
                  <summary className="cursor-pointer font-semibold hover:text-red-300">
                    Stack Trace
                  </summary>
                  <pre className="mt-2 text-xs bg-black/30 p-2 rounded overflow-x-auto whitespace-pre-wrap">
                    {errorDetails.stack}
                  </pre>
                </details>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Footer status */}
      <div className="mt-3 pt-2 border-t border-panel-border">
        <div className="flex items-center justify-between">
          <span className="text-xs text-text-secondary text-shadow-glass">
            {isSessionActive ? 'Session active' : 'Session inactive'}
            {sessionChild && ` (PID: ${sessionChild.pid})`}
          </span>
          <div className="flex items-center gap-1">
            {isSessionActive ? (
              <>
                <div className="w-1.5 h-1.5 bg-accent-green rounded-full animate-pulse"></div>
                <span className="text-xs text-text-secondary text-shadow-glass">Running</span>
              </>
            ) : (
              <>
                <div className="w-1.5 h-1.5 bg-gray-500 rounded-full"></div>
                <span className="text-xs text-text-secondary text-shadow-glass">Idle</span>
              </>
            )}
          </div>
        </div>
      </div>

      {/* Toast notification */}
      {showToast && (
        <Toast message="Skill copied to clipboard!" onClose={() => setShowToast(false)} />
      )}
    </div>
  );
};
