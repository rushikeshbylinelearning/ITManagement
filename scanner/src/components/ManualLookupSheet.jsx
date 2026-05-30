import React, { useState } from 'react';

export default function ManualLookupSheet({ onSubmit, disabled }) {
  const [value, setValue] = useState('');
  const [expanded, setExpanded] = useState(false);

  const handleSubmit = (e) => {
    e.preventDefault();
    const code = value.trim();
    if (!code || disabled) return;
    onSubmit(code);
  };

  return (
    <div className={`lookup-sheet${expanded ? ' lookup-sheet--open' : ''}`}>
      <button
        type="button"
        className="lookup-sheet__handle"
        onClick={() => setExpanded((o) => !o)}
        aria-expanded={expanded}
        aria-controls="manual-lookup-form"
      >
        <span className="lookup-sheet__handle-bar" aria-hidden />
        <span className="lookup-sheet__handle-label">
          {expanded ? 'Hide lookup' : 'Enter system ID manually'}
        </span>
      </button>

      <form
        id="manual-lookup-form"
        className="lookup-sheet__form"
        onSubmit={handleSubmit}
        hidden={!expanded}
      >
        <input
          type="text"
          value={value}
          onChange={(e) => setValue(e.target.value)}
          placeholder="SYS-0042 or paste QR link"
          autoComplete="off"
          autoCapitalize="characters"
          enterKeyHint="search"
          disabled={disabled}
        />
        <button type="submit" className="scan-btn scan-btn--primary" disabled={disabled || !value.trim()}>
          Look up asset
        </button>
      </form>
    </div>
  );
}
