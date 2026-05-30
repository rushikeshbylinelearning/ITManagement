import React from 'react';
import { createPortal } from 'react-dom';
import Banner from './Banner';

const Toast = ({ open, message, severity = 'info', onClose, multiline = false }) => {
  if (!open || !message) return null;

  const content = multiline && typeof message === 'string'
    ? message.split('\n').map((line, i) => (
        <p key={i} className={i > 0 ? 'mt-1' : ''}>{line}</p>
      ))
    : message;

  return createPortal(
    <div
      className="pointer-events-none fixed inset-x-0 bottom-6 z-[1400] flex justify-center px-4"
      role="status"
      aria-live="polite"
    >
      <div className="pointer-events-auto w-full max-w-lg sm:max-w-xl">
        <Banner severity={severity} onClose={onClose} className="shadow-lg">
          <div className="max-h-[40vh] overflow-y-auto break-words text-sm leading-relaxed">
            {content}
          </div>
        </Banner>
      </div>
    </div>,
    document.body,
  );
};

export default Toast;
