import React, { useEffect, useState } from 'react';

interface ToastProps {
  message: string;
  duration?: number;
  onClose: () => void;
}

export const Toast: React.FC<ToastProps> = ({ message, duration = 3000, onClose }) => {
  const [isVisible, setIsVisible] = useState(false);

  useEffect(() => {
    // Trigger animation
    setIsVisible(true);

    // Auto-dismiss after duration
    const timer = setTimeout(() => {
      setIsVisible(false);
      setTimeout(onClose, 300); // Wait for fade out animation
    }, duration);

    return () => clearTimeout(timer);
  }, [duration, onClose]);

  return (
    <div
      className={`fixed top-4 right-4 z-50 transition-all duration-300 ${
        isVisible ? 'opacity-100 translate-y-0' : 'opacity-0 -translate-y-2'
      }`}
    >
      <div className="glass-panel px-4 py-3 bg-accent-green/20 border-accent-green/50 shadow-[0_0_16px_rgba(16,185,129,0.3)]">
        <div className="flex items-center gap-2">
          <span className="text-lg">✓</span>
          <span className="text-sm text-text-primary text-shadow-glass font-medium">
            {message}
          </span>
        </div>
      </div>
    </div>
  );
};
