import React, { useCallback, useRef } from 'react';
import { getCurrentWindow } from '@tauri-apps/api/window';

type ResizeDirection =
  | 'n'
  | 'e'
  | 's'
  | 'w'
  | 'ne'
  | 'se'
  | 'sw'
  | 'nw';

const MIN_WIDTH = 400;
const MIN_HEIGHT = 250;

export const ResizeHandles: React.FC = () => {
  const resizing = useRef<{
    direction: ResizeDirection;
    startX: number;
    startY: number;
    startWidth: number;
    startHeight: number;
    startPosX: number;
    startPosY: number;
  } | null>(null);

  const handleMouseDown = useCallback(
    (direction: ResizeDirection) => async (e: React.MouseEvent) => {
      e.preventDefault();
      e.stopPropagation();

      const appWindow = getCurrentWindow();
      const size = await appWindow.outerSize();
      const position = await appWindow.outerPosition();

      resizing.current = {
        direction,
        startX: e.screenX,
        startY: e.screenY,
        startWidth: size.width,
        startHeight: size.height,
        startPosX: position.x,
        startPosY: position.y,
      };

      const handleMouseMove = async (e: MouseEvent) => {
        if (!resizing.current) return;

        const {
          direction,
          startX,
          startY,
          startWidth,
          startHeight,
          startPosX,
          startPosY,
        } = resizing.current;

        const deltaX = e.screenX - startX;
        const deltaY = e.screenY - startY;

        let newWidth = startWidth;
        let newHeight = startHeight;
        let newX = startPosX;
        let newY = startPosY;

        // Calculate new dimensions based on direction
        if (direction.includes('e')) {
          newWidth = Math.max(MIN_WIDTH, startWidth + deltaX);
        }
        if (direction.includes('w')) {
          const potentialWidth = startWidth - deltaX;
          if (potentialWidth >= MIN_WIDTH) {
            newWidth = potentialWidth;
            newX = startPosX + deltaX;
          }
        }
        if (direction.includes('s')) {
          newHeight = Math.max(MIN_HEIGHT, startHeight + deltaY);
        }
        if (direction.includes('n')) {
          const potentialHeight = startHeight - deltaY;
          if (potentialHeight >= MIN_HEIGHT) {
            newHeight = potentialHeight;
            newY = startPosY + deltaY;
          }
        }

        // Apply resize
        try {
          await appWindow.setSize({
            type: 'Physical',
            width: newWidth,
            height: newHeight,
          });

          // Update position for north/west directions
          if (direction.includes('n') || direction.includes('w')) {
            await appWindow.setPosition({
              type: 'Physical',
              x: newX,
              y: newY,
            });
          }
        } catch (error) {
          console.error('Error resizing window:', error);
        }
      };

      const handleMouseUp = () => {
        resizing.current = null;
        document.removeEventListener('mousemove', handleMouseMove);
        document.removeEventListener('mouseup', handleMouseUp);
      };

      document.addEventListener('mousemove', handleMouseMove);
      document.addEventListener('mouseup', handleMouseUp);
    },
    []
  );

  const handleStyle = 'absolute z-50';
  const edgeStyle = 'bg-white/5 backdrop-blur-sm hover:bg-accent-blue/30 hover:shadow-[0_0_16px_rgba(59,130,246,0.4)] transition-all duration-200 border border-white/10';
  const cornerStyle = 'bg-white/15 backdrop-blur-sm hover:bg-accent-blue/40 hover:shadow-[0_0_20px_rgba(59,130,246,0.5)] rounded-sm transition-all duration-200 hover:scale-125 border border-white/20';

  return (
    <>
      {/* Edge handles */}
      {/* Top */}
      <div
        className={`${handleStyle} ${edgeStyle} top-0 left-2 right-2 h-1 cursor-ns-resize`}
        onMouseDown={handleMouseDown('n')}
      />

      {/* Right */}
      <div
        className={`${handleStyle} ${edgeStyle} top-2 right-0 bottom-2 w-1 cursor-ew-resize`}
        onMouseDown={handleMouseDown('e')}
      />

      {/* Bottom */}
      <div
        className={`${handleStyle} ${edgeStyle} bottom-0 left-2 right-2 h-1 cursor-ns-resize`}
        onMouseDown={handleMouseDown('s')}
      />

      {/* Left */}
      <div
        className={`${handleStyle} ${edgeStyle} top-2 left-0 bottom-2 w-1 cursor-ew-resize`}
        onMouseDown={handleMouseDown('w')}
      />

      {/* Corner handles */}
      {/* Top-left */}
      <div
        className={`${handleStyle} ${cornerStyle} top-0 left-0 w-3 h-3 cursor-nwse-resize`}
        onMouseDown={handleMouseDown('nw')}
      />

      {/* Top-right */}
      <div
        className={`${handleStyle} ${cornerStyle} top-0 right-0 w-3 h-3 cursor-nesw-resize`}
        onMouseDown={handleMouseDown('ne')}
      />

      {/* Bottom-right */}
      <div
        className={`${handleStyle} ${cornerStyle} bottom-0 right-0 w-3 h-3 cursor-nwse-resize`}
        onMouseDown={handleMouseDown('se')}
      />

      {/* Bottom-left */}
      <div
        className={`${handleStyle} ${cornerStyle} bottom-0 left-0 w-3 h-3 cursor-nesw-resize`}
        onMouseDown={handleMouseDown('sw')}
      />
    </>
  );
};
