"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.emitCall = exports.emitEvent = exports.initSocket = void 0;
const auth_1 = require("../middleware/auth");
const ALL_ROOMS = ['admin-room', 'doctor-room', 'nurse-room', 'lab-room', 'radiology-room', 'pharmacy-room'];
const ROOMS_BY_ROLE = {
    super_admin: ALL_ROOMS,
    admin: ALL_ROOMS,
    doctor: ['doctor-room'],
    nurse: ['nurse-room'],
    lab_tech: ['lab-room'],
    radiologist: ['radiology-room'],
    pharmacist: ['pharmacy-room']
};
let ioInstance = null;
const initSocket = (io) => {
    ioInstance = io;
    io.of('/display');
    // Live updates carry patient names, so only signed-in staff may listen.
    io.use((socket, next) => {
        try {
            const user = (0, auth_1.readToken)(socket.handshake.auth?.token);
            if (user.role === 'patient')
                return next(new Error('Staff only'));
            socket.data.role = user.role;
            socket.data.userId = user.id;
            return next();
        }
        catch {
            return next(new Error('Sign in required'));
        }
    });
    io.on('connection', (socket) => {
        socket.join([...(ROOMS_BY_ROLE[socket.data.role] || []), `user:${socket.data.userId}`]);
    });
};
exports.initSocket = initSocket;
const emitEvent = (event, data, room) => {
    if (!ioInstance)
        return;
    if (room) {
        ioInstance.to(room).emit(event, data);
    }
    else {
        ioInstance.emit(event, data);
    }
};
exports.emitEvent = emitEvent;
/** The waiting-room screen listens here without signing in, so only a token and a room are ever sent. */
const emitCall = (call) => {
    ioInstance?.of('/display').emit('call', call);
};
exports.emitCall = emitCall;
