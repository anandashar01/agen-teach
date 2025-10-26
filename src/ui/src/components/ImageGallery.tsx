import React, { useState } from 'react';

export interface FrameImage {
  id: string;
  timestamp: number;
  image: string; // base64 data URL
  sequence: number;
}

interface ImageGalleryProps {
  frames: FrameImage[];
}

export const ImageGallery: React.FC<ImageGalleryProps> = ({ frames }) => {
  const [expandedFrame, setExpandedFrame] = useState<FrameImage | null>(null);

  const formatTime = (timestamp: number) => {
    const date = new Date(timestamp);
    return date.toLocaleTimeString('en-US', {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit'
    });
  };

  return (
    <>
      <div className="glass-panel p-3 h-full flex flex-col bg-[rgba(59,130,246,0.12)]">
        {/* Header */}
        <div className="flex items-center justify-between mb-2 border-b border-panel-border pb-1">
          <h3 className="text-sm font-semibold text-text-primary text-shadow-glass">
            Image Context
          </h3>
          <span className="text-xs text-text-secondary text-shadow-glass">
            {frames.length} frames
          </span>
        </div>

        {/* Horizontal scroll container */}
        <div className="flex-1 overflow-x-auto overflow-y-hidden custom-scrollbar">
          {frames.length === 0 ? (
            <div className="h-full flex items-center justify-center text-text-secondary text-shadow-glass text-sm">
              No frames captured yet...
            </div>
          ) : (
            <div className="flex gap-2 h-full pb-1">
              {frames.map((frame) => (
                <div
                  key={frame.id}
                  className="flex-shrink-0 group cursor-pointer"
                  onClick={() => setExpandedFrame(frame)}
                >
                  {/* Thumbnail container */}
                  <div className="relative h-full flex flex-col">
                    {/* Image */}
                    <div className="relative h-20 w-32 rounded-md overflow-hidden border border-panel-border transition-all duration-200 group-hover:border-accent-blue group-hover:shadow-lg">
                      <img
                        src={frame.image}
                        alt={`Frame ${frame.sequence}`}
                        className="w-full h-full object-cover transition-transform duration-200 group-hover:scale-105"
                      />
                      {/* Hover overlay */}
                      <div className="absolute inset-0 bg-black/0 group-hover:bg-black/20 transition-colors duration-200 flex items-center justify-center">
                        <span className="text-white text-xs opacity-0 group-hover:opacity-100 transition-opacity duration-200">
                          Click to expand
                        </span>
                      </div>
                    </div>
                    {/* Timestamp */}
                    <div className="text-xs text-text-secondary text-shadow-glass text-center mt-1">
                      {formatTime(frame.timestamp)}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Expanded modal */}
      {expandedFrame && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm"
          onClick={() => setExpandedFrame(null)}
        >
          <div
            className="relative max-w-[90vw] max-h-[90vh] glass-panel p-4"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header */}
            <div className="flex items-center justify-between mb-3 border-b border-panel-border pb-2">
              <div>
                <h3 className="text-lg font-semibold text-text-primary text-shadow-glass">
                  Frame #{expandedFrame.sequence}
                </h3>
                <p className="text-sm text-text-secondary text-shadow-glass">
                  {formatTime(expandedFrame.timestamp)}
                </p>
              </div>
              <button
                onClick={() => setExpandedFrame(null)}
                className="text-text-secondary hover:text-text-primary transition-colors px-3 py-1 rounded-md hover:bg-white/10"
              >
                ✕ Close
              </button>
            </div>

            {/* Full-size image */}
            <div className="relative max-h-[75vh] overflow-auto custom-scrollbar">
              <img
                src={expandedFrame.image}
                alt={`Frame ${expandedFrame.sequence}`}
                className="w-full h-auto rounded-md"
              />
            </div>
          </div>
        </div>
      )}
    </>
  );
};
