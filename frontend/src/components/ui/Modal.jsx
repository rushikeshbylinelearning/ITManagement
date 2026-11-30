import { useEffect } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';

const Modal = ({
  isOpen,
  onClose,
  title,
  children,
  footer,
  size = 'md',
  closeOnOverlayClick = true,
  showCloseButton = true,
}) => {
  useEffect(() => {
    if (!isOpen) return undefined;

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    return () => {
      document.body.style.overflow = previousOverflow;
    };
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return undefined;

    const handleEscape = (e) => {
      if (e.key === 'Escape') onClose();
    };

    document.addEventListener('keydown', handleEscape);
    return () => document.removeEventListener('keydown', handleEscape);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const sizeClasses = {
    sm: 'max-w-md',
    md: 'max-w-lg',
    lg: 'max-w-2xl',
    xl: 'max-w-4xl',
    full: 'max-w-[min(100%,80rem)]',
  };

  const heightClasses = {
    sm: 'max-h-[min(90dvh,720px)]',
    md: 'max-h-[min(90dvh,720px)]',
    lg: 'max-h-[min(90dvh,780px)]',
    xl: 'max-h-[min(92dvh,880px)]',
    full: 'max-h-[min(94dvh,960px)]',
  };

  const handleOverlayClick = () => {
    if (closeOnOverlayClick) onClose();
  };

  return createPortal(
    <div
      className="fixed inset-0 z-modal flex items-center justify-center p-2 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="modal-title"
    >
      <button
        type="button"
        className="absolute inset-0 bg-charcoal-900/50 backdrop-blur-[1px]"
        aria-label="Close modal"
        onClick={handleOverlayClick}
      />

      <div
        className={`relative z-10 flex w-full ${sizeClasses[size] || sizeClasses.md} ${heightClasses[size] || heightClasses.md} flex-col overflow-hidden rounded-xl border border-surface-border bg-surface-raised shadow-xl animate-slide-in`}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex shrink-0 items-center justify-between border-b border-surface-border px-4 py-4 sm:px-6">
          <h3 id="modal-title" className="text-lg font-semibold text-charcoal-800 sm:text-xl">
            {title}
          </h3>
          {showCloseButton && (
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg p-1.5 text-charcoal-400 transition-colors hover:bg-surface-muted hover:text-charcoal-600"
              aria-label="Close modal"
            >
              <X className="h-5 w-5" />
            </button>
          )}
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto p-4 sm:p-6">{children}</div>

        {footer && (
          <div className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-t border-surface-border bg-surface-muted/50 px-4 py-4 sm:px-6">
            {footer}
          </div>
        )}
      </div>
    </div>,
    document.body
  );
};

export default Modal;
