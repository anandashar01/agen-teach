import React from 'react';

export const WriterPanel: React.FC = () => {
  return (
    <div className="glass-panel p-4 h-full flex flex-col bg-[rgba(59,130,246,0.12)]">
      {/* Header */}
      <div className="flex items-center justify-between mb-3 border-b border-panel-border pb-2">
        <h3 className="text-sm font-semibold text-text-primary text-shadow-glass">
          Agent 2: Writer (Skill Compiler)
        </h3>
        <span className="text-xs text-accent-blue text-shadow-glass">Listening</span>
      </div>

      {/* Content */}
      <div className="flex-1 flex flex-col items-center justify-center text-center">
        <div className="mb-4">
          <div className="w-12 h-12 rounded-full bg-accent-blue/20 flex items-center justify-center">
            <span className="text-2xl">✍️</span>
          </div>
        </div>

        <p className="text-sm text-text-secondary text-shadow-glass mb-2">
          Skill Compilation Status
        </p>

        <div className="text-xs text-text-secondary text-shadow-glass space-y-1">
          <p>No actions detected yet...</p>
          <p className="text-xs opacity-50 mt-3">
            [Will show skill writing progress]
          </p>
          <p className="text-xs opacity-50">
            [Parameters discovered]
          </p>
          <p className="text-xs opacity-50">
            [Tests generated]
          </p>
        </div>
      </div>

      {/* Footer status */}
      <div className="mt-3 pt-2 border-t border-panel-border">
        <div className="flex items-center justify-between">
          <span className="text-xs text-text-secondary text-shadow-glass">Phase 3-5: Pending</span>
          <div className="flex items-center gap-1">
            <div className="w-1.5 h-1.5 bg-gray-500 rounded-full"></div>
            <span className="text-xs text-text-secondary text-shadow-glass">Stub Mode</span>
          </div>
        </div>
      </div>
    </div>
  );
};