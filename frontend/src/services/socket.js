import { io } from 'socket.io-client';

let socket = null;

/**
 * Get the backend URL for Socket.io connection
 */
function getSocketURL() {
  if (import.meta.env.PROD) {
    // Production: same origin (Apache reverse proxy handles /socket.io)
    return window.location.origin;
  }
  // Development: direct to backend port
  return 'http://localhost:5001';
}

/**
 * Initialize Socket.io connection
 * Should be called after successful authentication
 */
export function initSocket() {
  if (socket?.connected) {
    console.log('[Socket] Already connected');
    return socket;
  }

  const url = getSocketURL();
  console.log('[Socket] Connecting to:', url);

  socket = io(url, {
    withCredentials: true,
    transports: ['websocket', 'polling'],
    reconnection: true,
    reconnectionDelay: 1000,
    reconnectionDelayMax: 5000,
    reconnectionAttempts: 5,
  });

  socket.on('connect', () => {
    console.log('[Socket] Connected:', socket.id);
  });

  socket.on('disconnect', (reason) => {
    console.log('[Socket] Disconnected:', reason);
  });

  socket.on('connect_error', (error) => {
    console.error('[Socket] Connection error:', error.message);
  });

  return socket;
}

/**
 * Disconnect Socket.io
 * Should be called on logout
 */
export function disconnectSocket() {
  if (socket) {
    console.log('[Socket] Disconnecting...');
    socket.disconnect();
    socket = null;
  }
}

/**
 * Get the active socket instance
 */
export function getSocket() {
  return socket;
}

/**
 * Subscribe to real-time ticket updates
 * @param {Function} callback - Called with ticket data
 */
export function onTicketUpdate(callback) {
  if (!socket) {
    console.warn('[Socket] Not connected, cannot subscribe to ticket updates');
    return;
  }
  socket.on('ticket:updated', callback);
}

/**
 * Subscribe to real-time ticket creations
 * @param {Function} callback - Called with new ticket data
 */
export function onTicketCreated(callback) {
  if (!socket) {
    console.warn('[Socket] Not connected, cannot subscribe to ticket creations');
    return;
  }
  socket.on('ticket:created', callback);
}

/**
 * Subscribe to real-time system updates
 * @param {Function} callback - Called with system data
 */
export function onSystemUpdate(callback) {
  if (!socket) {
    console.warn('[Socket] Not connected, cannot subscribe to system updates');
    return;
  }
  socket.on('system:updated', callback);
}

/**
 * Subscribe to real-time allocation updates
 * @param {Function} callback - Called with allocation data
 */
export function onAllocationUpdate(callback) {
  if (!socket) {
    console.warn('[Socket] Not connected, cannot subscribe to allocation updates');
    return;
  }
  socket.on('allocation:updated', callback);
}

/**
 * Subscribe to required logout events (nearing 12-hour limit)
 * @param {Function} callback - Called with { message, remainingMinutes }
 */
export function onRequiredLogout(callback) {
  if (!socket) {
    console.warn('[Socket] Not connected, cannot subscribe to required logout');
    return;
  }
  socket.on('required-logout', callback);
}

/**
 * Subscribe to forced logout events (12-hour limit exceeded)
 * @param {Function} callback - Called with { message }
 */
export function onForcedLogout(callback) {
  if (!socket) {
    console.warn('[Socket] Not connected, cannot subscribe to forced logout');
    return;
  }
  socket.on('forced-logout', callback);
}

/**
 * Unsubscribe from all events
 */
export function unsubscribeAll() {
  if (socket) {
    socket.removeAllListeners();
  }
}

export default {
  initSocket,
  disconnectSocket,
  getSocket,
  onTicketUpdate,
  onTicketCreated,
  onSystemUpdate,
  onAllocationUpdate,
  onRequiredLogout,
  onForcedLogout,
  unsubscribeAll,
};
