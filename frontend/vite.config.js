// vite.config.js

import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import path from 'path'; // ✅ STEP 1: Import the 'path' module

// https://vitejs.dev/config/
export default defineConfig({
  plugins: [react()],

  // --- ADD OR UPDATE THE SERVER PROXY CONFIGURATION ---
  server: {
    port: 5174,
    fs: {
      allow: ['..'],
    },
    proxy: {
      '/api': {
        target: 'http://localhost:5001', // Ensure this is your backend's port
        changeOrigin: true,
      },
    },
  },

  // ✅ STEP 2: ADD THE RESOLVE.ALIAS CONFIGURATION
  resolve: {
    alias: {
      // This maps the '@' symbol to the '/src' directory
      '@': path.resolve(__dirname, './src'),
    },
  },

  // ✅ OPTIMIZATION: Build configuration for better code splitting
  build: {
    // Increase chunk size warning limit to 1000kb (from default 500kb)
    chunkSizeWarningLimit: 1000,
    
    // Optimize rollup options for better code splitting
    rollupOptions: {
      output: {
        // Create separate chunks for vendor libraries
        manualChunks: {
          // React and React DOM
          'react-vendor': ['react', 'react-dom', 'react-router-dom'],
          
          // Charts and data visualization
          'charts-vendor': ['recharts', 'react-countup'],
          
          // Utility libraries
          'utils-vendor': ['axios', 'date-fns', 'socket.io-client']
        }
      }
    },
    
    // Enable source maps for debugging (disable in production for smaller builds)
    sourcemap: process.env.NODE_ENV !== 'production',
    
    // Optimize for production
    minify: 'terser',
    terserOptions: {
      compress: {
        drop_console: process.env.NODE_ENV === 'production',
        drop_debugger: process.env.NODE_ENV === 'production'
      }
    }
  }
});