"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.emitEvent = exports.initSocket = void 0;
let ioInstance = null;
const initSocket = (io) => {
    ioInstance = io;
    io.on('connection', (socket) => {
        console.log(`[Socket.IO] Client connected: ${socket.id}`);
        // Join room based on role or department
        socket.on('join-room', (roomName) => {
            socket.join(roomName);
            console.log(`[Socket.IO] Socket ${socket.id} joined room: ${roomName}`);
        });
        socket.on('leave-room', (roomName) => {
            socket.leave(roomName);
        });
        socket.on('disconnect', () => {
            console.log(`[Socket.IO] Client disconnected: ${socket.id}`);
        });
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
