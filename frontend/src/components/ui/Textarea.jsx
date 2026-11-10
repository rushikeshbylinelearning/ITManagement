import { forwardRef } from 'react';

const Textarea = forwardRef(({
  label,
  error,
  helperText,
  required = false,
  rows = 4,
  className = '',
  ...props
}, ref) => {
  const textareaClasses = [
    'input',
    error && 'input-error',
    className
  ].filter(Boolean).join(' ');
  
  return (
    <div className="w-full">
      {label && (
        <label className="label">
          {label}
          {required && <span className="text-danger-500 ml-1">*</span>}
        </label>
      )}
      <textarea
        ref={ref}
        rows={rows}
        className={textareaClasses}
        {...props}
      />
      {error && (
        <p className="error-text">{error}</p>
      )}
      {helperText && !error && (
        <p className="text-sm text-charcoal-500 mt-1">{helperText}</p>
      )}
    </div>
  );
});

Textarea.displayName = 'Textarea';

export default Textarea;
