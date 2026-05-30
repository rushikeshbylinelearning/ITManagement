import React, { useEffect } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';
import './Modal.css';

const Modal = ({
  open,
  onClose,
  title,
  children,
  footer,
  wide = false,
  dialogClassName = '',
  overlayClassName = '',
  ariaLabelledBy,
  bodyClassName = '',
  footerClassName = '',
}) => {
  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => {
      if (e.key === 'Escape') onClose?.();
    };
    document.addEventListener('keydown', onKey);
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = '';
    };
  }, [open, onClose]);

  if (!open) return null;

  return createPortal(
    <div
      className={`app-modal-overlay ${overlayClassName}`.trim()}
      role="presentation"
      onClick={onClose}
    >
      <div
        className={`app-modal-dialog ${wide ? 'app-modal-dialog--wide' : ''} ${dialogClassName}`.trim()}
        role="dialog"
        aria-modal="true"
        aria-labelledby={ariaLabelledBy || (title ? 'modal-title' : undefined)}
        onClick={(e) => e.stopPropagation()}
      >
        {title ? (
          <div className="app-modal-header">
            <h2 id="modal-title" className="app-modal-title">
              {title}
            </h2>
            <button
              type="button"
              onClick={onClose}
              className="app-modal-close"
              aria-label="Close"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        ) : null}
        <div className={`app-modal-body ${bodyClassName}`.trim()}>{children}</div>
        {footer ? (
          <div className={`app-modal-footer ${footerClassName}`.trim()}>
            {footer}
          </div>
        ) : null}
      </div>
    </div>,
    document.body,
  );
};

export default Modal;
