"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = __importDefault(require("express"));
const http_1 = __importDefault(require("http"));
const socket_io_1 = require("socket.io");
const cors_1 = __importDefault(require("cors"));
const dotenv_1 = __importDefault(require("dotenv"));
const db_1 = require("./config/db");
const seedData_1 = require("./seed/seedData");
const socketHandler_1 = require("./sockets/socketHandler");
const apiRoutes_1 = __importDefault(require("./routes/apiRoutes"));
dotenv_1.default.config();
const app = (0, express_1.default)();
const server = http_1.default.createServer(app);
const io = new socket_io_1.Server(server, {
    cors: {
        origin: '*',
        methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE']
    }
});
// Middleware
app.use((0, cors_1.default)());
app.use(express_1.default.json());
// Routes
app.use('/api', apiRoutes_1.default);
app.get('/health', (req, res) => {
    res.json({ status: 'ok', system: 'MediCare HIMS API', timestamp: new Date() });
});
// Init Socket.IO
(0, socketHandler_1.initSocket)(io);
const PORT = process.env.PORT || 5000;
const startServer = async () => {
    try {
        // Start listening on port immediately
        server.listen(PORT, async () => {
            console.log(`=======================================================`);
            console.log(`   MediCare HIMS API Server running on port ${PORT}`);
            console.log(`   Health Check: http://localhost:${PORT}/health`);
            console.log(`=======================================================`);
            // Connect to MongoDB Atlas & seed initial data safely
            try {
                const connected = await (0, db_1.connectDB)();
                if (connected) {
                    await (0, seedData_1.seedDatabase)();
                }
            }
            catch (dbErr) {
                console.warn('[Database] Initial connection error, continuing on in-memory store:', dbErr);
            }
        });
    }
    catch (error) {
        console.error('Failed to start MediCare server:', error);
        process.exit(1);
    }
};
startServer();
