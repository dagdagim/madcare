import { Server as SocketIOServer, Socket } from 'socket.io';
import { signedIn } from '../middleware/auth';

const ALL_ROOMS = ['admin-room', 'doctor-room', 'nurse-room', 'lab-room', 'radiology-room', 'pharmacy-room'];
const ROOMS_BY_ROLE: Record<string, string[]> = {
  super_admin: ALL_ROOMS,
  admin: ALL_ROOMS,
  doctor: ['doctor-room'],
  nurse: ['nurse-room'],
  lab_tech: ['lab-room'],
  radiologist: ['radiology-room'],
  pharmacist: ['pharmacy-room']
};

let ioInstance: SocketIOServer | null = null;

export const initSocket = (io: SocketIOServer) => {
  ioInstance = io;
  io.of('/display');

  // Live updates carry patient names, so only signed-in staff may listen.
  io.use(async (socket, next) => {
    try {
      const user = await signedIn(socket.handshake.auth?.token);
      if (!user || user.mustChangePassword) return next(new Error('Sign in required'));
      if (user.role === 'patient') return next(new Error('Staff only'));
      socket.data.role = user.role;
      socket.data.userId = user._id;
      return next();
    } catch {
      return next(new Error('Sign in required'));
    }
  });

  io.on('connection', (socket: Socket) => {
    socket.join([...(ROOMS_BY_ROLE[socket.data.role] || []), `user:${socket.data.userId}`]);
  });
};

/** Live updates stop at once when someone's sign-in ends. */
export const dropSockets = (userId: string) => ioInstance?.in(`user:${userId}`).disconnectSockets(true);

export const emitEvent = (event: string, data: any, room?: string) => {
  if (!ioInstance) return;
  if (room) {
    ioInstance.to(room).emit(event, data);
  } else {
    ioInstance.emit(event, data);
  }
};

/** The waiting-room screen listens here without signing in, so only a token and a room are ever sent. */
export const emitCall = (call: { token: string; room: string; calledAt: Date }) => {
  ioInstance?.of('/display').emit('call', call);
};
