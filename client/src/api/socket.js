import { io } from 'socket.io-client';
import api from './axios';

const SOCKET_URL = import.meta.env.VITE_SOCKET_URL || 'http://localhost:5000';

export const socket = io(SOCKET_URL, {
  autoConnect: false,
  withCredentials: true,
});

export function connectSocket() {
  if (!socket.connected) {
    socket.connect();
  }
}

export function disconnectSocket() {
  if (socket.connected) {
    socket.disconnect();
  }
}

function waitForConnect(timeoutMs = 6000) {
  if (socket.connected) return Promise.resolve();
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      cleanup();
      reject(new Error(`Cannot reach game server at ${SOCKET_URL}`));
    }, timeoutMs);

    const onConnect = () => {
      cleanup();
      resolve();
    };
    const onError = (err) => {
      cleanup();
      reject(err instanceof Error ? err : new Error(err?.message || 'Socket connection failed'));
    };
    const cleanup = () => {
      clearTimeout(timer);
      socket.off('connect', onConnect);
      socket.off('connect_error', onError);
    };

    socket.once('connect', onConnect);
    socket.once('connect_error', onError);
    socket.connect();
  });
}

export async function ensureSocketConnected() {
  if (socket.connected) return;
  try {
    await waitForConnect();
  } catch (err) {
    const msg = String(err?.message || '').toLowerCase();
    if (msg.includes('auth') || msg.includes('expired') || msg.includes('token')) {
      await api.post('/auth/refresh');
      await waitForConnect();
      return;
    }
    throw err;
  }
}
