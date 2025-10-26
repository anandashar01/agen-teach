import React from 'react';

export const ActorPanel: React.FC = () => {
  return (
    <div className="glass-panel p-4 h-full flex flex-col bg-[rgba(139,92,246,0.12)]">
      {/* Header */}
      <div className="flex items-center justify-between mb-3 border-b border-panel-border pb-2">
        <h3 className="text-sm font-semibold text-text-primary text-shadow-glass">
          Agent 1: Actor (Executor)
        </h3>
        <span className="text-xs text-accent-purple text-shadow-glass">Ready</span>
      </div>

      {/* Content */}
      <div className="flex-1 flex flex-col items-center justify-center text-center">
        <div className="mb-4">
          <div className="w-12 h-12 rounded-full bg-accent-purple/20 flex items-center justify-center">
            <span className="text-2xl">⚡</span>
          </div>
        </div>

        <p className="text-sm text-text-secondary text-shadow-glass mb-2">
          Executor Agent Status
        </p>

        <div className="text-xs text-text-secondary text-shadow-glass space-y-1">
          <p>Awaiting action detection...</p>
          <p className="text-xs opacity-50 mt-3">
            [Will show MCP tool executions]
          </p>
          <p className="text-xs opacity-50">
            [Will show success/failure status]
          </p>
        </div>
      </div>

      {/* Footer status */}
      <div className="mt-3 pt-2 border-t border-panel-border">
        <div className="flex items-center justify-between">
          <span className="text-xs text-text-secondary text-shadow-glass">Phase 4: Pending</span>
          <div className="flex items-center gap-1">
            <div className="w-1.5 h-1.5 bg-gray-500 rounded-full"></div>
            <span className="text-xs text-text-secondary text-shadow-glass">Stub Mode</span>
          </div>
        </div>
      </div>
    </div>
  );
};