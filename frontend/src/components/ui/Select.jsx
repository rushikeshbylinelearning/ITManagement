import { forwardRef } from 'react';

const Select = forwardRef(({
  label,
  error,
  options = [],
  placeholder = 'Select an option',
  required = false,
  className = '',
  children,
  ...props
}, ref) => {
  const selectClasses = [
    'input',
    error && 'input-error',
    className
  ].filter(Boolean).join(' ');
  const hasOptions = Array.isArray(options) && options.length > 0;
  const showPlaceholder = Boolean(placeholder) && (hasOptions || !children);
  
  return (
    <div className="w-full">
      {label && (
        <label className="label">
          {label}
          {required && <span className="text-danger-500 ml-1">*</span>}
        </label>
      )}
      <select
        ref={ref}
        className={selectClasses}
        {...props}
      >
        {showPlaceholder && (
          <option value="">{placeholder}</option>
        )}
        {options.map((option) => (
          <option
            key={option.value}
            value={option.value}
            disabled={option.disabled}
          >
            {option.label}
          </option>
        ))}
        {children}
      </select>
      {error && (
        <p className="error-text">{error}</p>
      )}
    </div>
  );
});

Select.displayName = 'Select';

export default Select;
