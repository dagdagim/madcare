"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
require("dotenv/config");
const express_1 = __importDefault(require("express"));
const http_1 = __importDefault(require("http"));
const socket_io_1 = require("socket.io");
const cors_1 = __importDefault(require("cors"));
const client_1 = require("./db/client");
const seedData_1 = require("./seed/seedData");
const socketHandler_1 = require("./sockets/socketHandler");
const apiRoutes_1 = __importDefault(require("./routes/apiRoutes"));
const live_1 = require("./config/live");
const reminderControllers_1 = require("./controllers/reminderControllers");
const registration_1 = require("./services/registration");
const bookingControllers_1 = require("./controllers/bookingControllers");
const chapaControllers_1 = require("./controllers/chapaControllers");
const app = (0, express_1.default)();
const server = http_1.default.createServer(app);
const io = new socket_io_1.Server(server, {
    cors: {
        origin: '*',
        methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE']
    }
});
// Middleware
// Render passes requests on, so the caller's address is the last one it adds. Addresses the caller wrote are not believed.
if ((0, live_1.isLive)())
    app.set('trust proxy', 1);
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
        // Nobody can sign in before the database answers, so no record can be lost while it starts.
        await (0, client_1.connectDB)();
        if ((0, client_1.isDemo)() || process.env.SEED_DEMO_DATA === 'true')
            await (0, seedData_1.seedDatabase)();
    }
    catch (error) {
        console.error('[Database] The server did not start:', error.cause?.message || error.message);
        process.exit(1);
    }
    server.listen(PORT, () => console.log(`MediCare server is running on port ${PORT}. Health check: http://localhost:${PORT}/health`));
    (0, reminderControllers_1.startReminders)();
    (0, chapaControllers_1.startChapaChecks)();
    (0, registration_1.startBookings)();
    (0, bookingControllers_1.startDroppingUnpaid)();
};
process.on('uncaughtException', (err) => {
    console.error('[Process] Uncaught Exception:', err);
});
process.on('unhandledRejection', (reason, promise) => {
    console.error('[Process] Unhandled Rejection at:', promise, 'reason:', reason);
});
startServer();
