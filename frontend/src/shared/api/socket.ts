import { io, type Socket } from 'socket.io-client';
import { useAuth } from '../store/auth';

let socket: Socket | null = null;
let socketToken: string | null = null;

/** One shared Socket.IO connection per session (namespace /game), recreated when the token changes. */
export function getSocket(): Socket {
  const token = useAuth.getState().token;
  if (!socket || socketToken !== token) {
    socket?.disconnect();
    socket = io('/game', { auth: { token }, transports: ['websocket'] });
    socketToken = token;
  }
  return socket;
}

export function disconnectSocket() {
  socket?.disconnect();
  socket = null;
  socketToken = null;
}
