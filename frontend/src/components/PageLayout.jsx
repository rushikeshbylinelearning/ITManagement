import React from 'react';

/**
 * A master layout component for all pages.
 * It provides a consistent container, a header with a title, and an action area.
 */
const PageLayout = ({ title, actions, children, compact = true }) => {
  const pad = compact ? 'px-2.5 pb-2.5' : 'px-4 pb-4';
  const headerPad = compact ? 'pt-2.5 mb-3' : 'pt-4 mb-4';

  return (
    <div
      className={`flex min-h-0 flex-grow flex-col items-stretch rounded-none bg-white ${pad}`}
    >
      {title ? (
        <header
          className={`flex items-center justify-between ${headerPad}`}
        >
          <h1 className="text-xl font-bold text-gray-900">{title}</h1>
          <div>{actions}</div>
        </header>
      ) : null}

      <div className="flex min-h-0 flex-grow flex-col justify-start [&>*]:min-h-0 [&>*]:w-full [&>*]:flex-[1_1_auto]">
        {children}
      </div>
    </div>
  );
};

export default PageLayout;
