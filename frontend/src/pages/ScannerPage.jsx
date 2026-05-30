import React from 'react';
import ScannerApp from '../../../scanner/src/App';
import '../../../scanner/src/styles/scanner.css';

/**
 * Embedded scanner route in the main portal (no auth required).
 * The standalone app in /scanner can be deployed separately for mobile use.
 */
export default function ScannerPage() {
  return <ScannerApp embedded />;
}
