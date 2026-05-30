import React from 'react';

const Spinner = ({ className = '' }) => (
  <div
    className={`inline-block h-8 w-8 animate-spin rounded-full border-2 border-solid border-[#D32F2F] border-r-transparent ${className}`.trim()}
    role="status"
    aria-label="Loading"
  />
);

export default Spinner;
