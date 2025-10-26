import React, { useEffect, useRef, useState } from 'react';
import type { TranscriptMessage } from '../lib/websocket';

interface TranscriptPanelProps {
  messages: TranscriptMessage[];
}

export const TranscriptPanel: React.FC<TranscriptPanelProps> = ({ messages }) => {
  const scrollRef = useRef<HTMLDivElement>(null);

  // Auto-scroll to bottom when new messages arrive
  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages]);

  const formatTime = (timestamp: number) => {
    const date = new Date(timestamp);
    return date.toLocaleTimeString('en-US', {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit'
    });
  };

  return (
    <div className="glass-panel p-4 h-full flex flex-col bg-[rgba(16,185,129,0.12)]">
      {/* Header */}
      <div className="flex items-center justify-between mb-3 border-b border-panel-border pb-2">
        <h3 className="text-sm font-semibold text-text-primary text-shadow-glass">
          Feed
        </h3>
        <span className="text-xs text-text-secondary text-shadow-glass">
          {messages.length} messages
        </span>
      </div>

      {/* Messages */}
      <div
        ref={scrollRef}
        className="flex-1 overflow-y-auto custom-scrollbar space-y-2 pr-1"
      >
        {messages.length === 0 ? (
          <div className="text-center text-text-secondary text-shadow-glass text-sm py-8">
            Waiting for conversation to begin...
          </div>
        ) : (
          messages.map((message, index) => (
            <div
              key={index}
              className={`flex gap-2 ${
                message.speaker === 'user' ? 'items-start' : 'items-start'
              }`}
            >
              {/* Timestamp */}
              <span className="text-xs text-text-secondary text-shadow-glass mt-1 min-w-[60px]">
                {formatTime(message.timestamp)}
              </span>

              {/* Speaker icon */}
              <span className="text-sm mt-0.5">
                {message.speaker === 'user' && '👤'}
                {message.speaker === 'agent' && '🤖'}
                {message.speaker === 'listener' && '🎯'}
                {message.speaker === 'executor' && '⚙️'}
              </span>

              {/* Message text */}
              <div className="flex-1">
                <span
                  className={`text-xs font-medium text-shadow-glass ${
                    message.speaker === 'user'
                      ? 'text-accent-blue'
                      : message.speaker === 'agent'
                      ? 'text-accent-green'
                      : message.speaker === 'listener'
                      ? 'text-yellow-400'
                      : 'text-orange-400'
                  }`}
                >
                  {message.speaker === 'user' && 'User'}
                  {message.speaker === 'agent' && 'Agent'}
                  {message.speaker === 'listener' && 'Listener'}
                  {message.speaker === 'executor' && 'Executor'}
                </span>
                <p className="text-sm text-text-primary text-shadow-glass mt-0.5">
                  {message.text}
                </p>
              </div>
            </div>
          ))
        )}
      </div>

      {/* Status indicator */}
      <div className="mt-3 pt-2 border-t border-panel-border flex items-center gap-2">
        <div className="relative">
          <div className="w-2 h-2 bg-accent-green rounded-full animate-pulse"></div>
          <div className="absolute inset-0 w-2 h-2 bg-accent-green rounded-full animate-ping"></div>
        </div>
        <span className="text-xs text-text-secondary text-shadow-glass">Connected</span>
      </div>
    </div>
  );
};