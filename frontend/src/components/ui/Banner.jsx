import React from 'react';
import { AlertCircle, AlertTriangle, Info, CheckCircle, X } from 'lucide-react';

const SEVERITY = {
  error: {
    bg: 'bg-red-50 border-red-200 text-red-800',
    icon: AlertCircle,
    iconClass: 'text-red-600',
  },
  warning: {
    bg: 'bg-amber-50 border-amber-200 text-amber-900',
    icon: AlertTriangle,
    iconClass: 'text-amber-600',
  },
  info: {
    bg: 'bg-blue-50 border-blue-200 text-blue-900',
    icon: Info,
    iconClass: 'text-blue-600',
  },
  success: {
    bg: 'bg-green-50 border-green-200 text-green-900',
    icon: CheckCircle,
    iconClass: 'text-green-600',
  },
};

const Banner = ({ severity = 'info', children, onClose, className = '' }) => {
  const config = SEVERITY[severity] || SEVERITY.info;
  const Icon = config.icon;

  return (
    <div
      className={`flex items-start gap-3 rounded border px-4 py-3 text-sm ${config.bg} ${className}`.trim()}
      role="alert"
    >
      <Icon className={`mt-0.5 h-5 w-5 shrink-0 ${config.iconClass}`} aria-hidden />
      <div className="min-w-0 flex-1 break-words">{children}</div>
      {onClose ? (
        <button
          type="button"
          onClick={onClose}
          className="shrink-0 rounded p-0.5 opacity-70 hover:opacity-100"
          aria-label="Dismiss"
        >
          <X className="h-4 w-4" />
        </button>
      ) : null}
    </div>
  );
};

export default Banner;
