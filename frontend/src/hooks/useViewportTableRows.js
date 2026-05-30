import { useState, useEffect } from 'react';

/**
 * Rows per page sized to viewport so list chrome + pagination fit without page scroll.
 */
export function useViewportTableRows({ min = 8, max = 16, fallback = 10 } = {}) {
  const [itemsPerPage, setItemsPerPage] = useState(fallback);

  useEffect(() => {
    const calc = () => {
      const rowHeight = 30;
      const chrome = 220;
      const rows = Math.floor((window.innerHeight - chrome) / rowHeight);
      setItemsPerPage(Math.max(min, Math.min(max, rows || fallback)));
    };

    calc();
    window.addEventListener('resize', calc);
    return () => window.removeEventListener('resize', calc);
  }, [min, max, fallback]);

  return itemsPerPage;
}
