const Spinner = ({ size = 'md', color = 'primary', className = '' }) => {
  const sizeClasses = {
    sm: 'w-4 h-4',
    md: 'w-6 h-6',
    lg: 'w-8 h-8',
    xl: 'w-12 h-12',
  };
  
  const colorClasses = {
    primary: 'text-primary-600',
    white: 'text-surface-raised',
    gray: 'text-charcoal-500',
  };
  
  return (
    <div className={`spinner ${sizeClasses[size]} ${colorClasses[color]} ${className}`} />
  );
};

// Full page loading spinner
export const PageSpinner = () => {
  return (
    <div className="flex items-center justify-center min-h-screen">
      <div className="text-center">
        <Spinner size="xl" />
        <p className="mt-4 text-charcoal-500">Loading...</p>
      </div>
    </div>
  );
};

export default Spinner;
