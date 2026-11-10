import { ChevronLeft, ChevronRight } from 'lucide-react';

const Pagination = ({ currentPage, totalPages, onPageChange, showInfo = true }) => {
  const pages = [];
  const maxVisiblePages = 5;

  let startPage = Math.max(1, currentPage - Math.floor(maxVisiblePages / 2));
  let endPage = Math.min(totalPages, startPage + maxVisiblePages - 1);

  if (endPage - startPage < maxVisiblePages - 1) {
    startPage = Math.max(1, endPage - maxVisiblePages + 1);
  }

  for (let i = startPage; i <= endPage; i++) {
    pages.push(i);
  }

  const handlePrevious = () => {
    if (currentPage > 1) onPageChange(currentPage - 1);
  };

  const handleNext = () => {
    if (currentPage < totalPages) onPageChange(currentPage + 1);
  };

  if (totalPages <= 1) return null;

  const pageBtn =
    'relative inline-flex items-center rounded-lg border border-surface-border bg-surface-raised px-3 py-2 text-sm font-medium text-charcoal-700 hover:bg-surface-muted disabled:cursor-not-allowed disabled:opacity-50';

  return (
    <div className="flex flex-col gap-3 border-t border-surface-border bg-surface-raised px-3 py-3 sm:flex-row sm:items-center sm:justify-between sm:px-6">
      {showInfo && (
        <p className="text-sm text-charcoal-500">
          Page <span className="font-medium text-charcoal-700">{currentPage}</span> of{' '}
          <span className="font-medium text-charcoal-700">{totalPages}</span>
        </p>
      )}

      <div className="flex flex-wrap items-center justify-between gap-2 sm:justify-end">
        <button
          type="button"
          onClick={handlePrevious}
          disabled={currentPage === 1}
          className={pageBtn}
        >
          <ChevronLeft className="mr-1 h-4 w-4" />
          Previous
        </button>

        <div className="hidden gap-1 sm:flex">
          {startPage > 1 && (
            <>
              <button type="button" onClick={() => onPageChange(1)} className={pageBtn}>
                1
              </button>
              {startPage > 2 && (
                <span className="flex items-center px-2 text-charcoal-400">...</span>
              )}
            </>
          )}

          {pages.map((page) => (
            <button
              type="button"
              key={page}
              onClick={() => onPageChange(page)}
              className={`relative inline-flex items-center rounded-lg px-3 py-2 text-sm font-medium ${
                page === currentPage
                  ? 'bg-primary-700 text-surface-raised'
                  : 'border border-surface-border bg-surface-raised text-charcoal-700 hover:bg-surface-muted'
              }`}
            >
              {page}
            </button>
          ))}

          {endPage < totalPages && (
            <>
              {endPage < totalPages - 1 && (
                <span className="flex items-center px-2 text-charcoal-400">...</span>
              )}
              <button
                type="button"
                onClick={() => onPageChange(totalPages)}
                className={pageBtn}
              >
                {totalPages}
              </button>
            </>
          )}
        </div>

        <button
          type="button"
          onClick={handleNext}
          disabled={currentPage === totalPages}
          className={pageBtn}
        >
          Next
          <ChevronRight className="ml-1 h-4 w-4" />
        </button>
      </div>
    </div>
  );
};

export default Pagination;
