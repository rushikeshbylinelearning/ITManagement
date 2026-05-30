import React from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';

/**
 * MUI-compatible pagination: onChange(event, page)
 */
const Pagination = ({ count = 1, page = 1, onChange, className = '' }) => {
  const total = Math.max(1, count);
  const current = Math.min(Math.max(1, page), total);

  const go = (next) => {
    if (next < 1 || next > total || next === current) return;
    onChange?.({ type: 'click' }, next);
  };

  return (
    <nav
      className={`inline-flex items-center gap-1 ${className}`.trim()}
      aria-label="Pagination"
    >
      <button
        type="button"
        disabled={current <= 1}
        onClick={() => go(current - 1)}
        className="rounded border border-gray-300 p-1.5 text-gray-700 enabled:hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-40"
        aria-label="Previous page"
      >
        <ChevronLeft className="h-5 w-5" />
      </button>
      <span className="min-w-[4rem] px-2 text-center text-sm text-gray-700">
        {current} / {total}
      </span>
      <button
        type="button"
        disabled={current >= total}
        onClick={() => go(current + 1)}
        className="rounded border border-gray-300 p-1.5 text-gray-700 enabled:hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-40"
        aria-label="Next page"
      >
        <ChevronRight className="h-5 w-5" />
      </button>
    </nav>
  );
};

export default Pagination;
