import { Link } from 'react-router-dom';
import { Button } from '@/components/ui';

export function NotFoundPage() {
  return (
    <div className="flex min-h-screen min-h-dvh items-center justify-center bg-surface px-4">
      <div className="max-w-md text-center">
        <p className="text-6xl font-semibold text-primary-400 sm:text-7xl">404</p>
        <h1 className="mt-4 text-xl font-semibold text-charcoal-800 sm:text-2xl">
          Page not found
        </h1>
        <p className="mt-2 text-sm text-charcoal-500">
          The page you&apos;re looking for doesn&apos;t exist or has been moved.
        </p>
        <div className="mt-8">
          <Link to="/dashboard">
            <Button variant="primary">Go to Dashboard</Button>
          </Link>
        </div>
      </div>
    </div>
  );
}
