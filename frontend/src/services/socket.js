// frontend/src/services/socket.js
import { io } from 'socket.io-client';

// ✅ FIX: Aligned URL with api.js for consistent local development.
// Change this to your production URL when you deploy.
// const URL = 'http://localhost:5001';
const URL = 'https://itmanagement.bylinelms.com';

export const socket = io(URL, {
  autoConnect: false // We will connect manually from the component
});