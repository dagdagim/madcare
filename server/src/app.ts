import 'dotenv/config';
import express from 'express';
import http from 'http';
import { Server as SocketIOServer } from 'socket.io';
import cors from 'cors';

import { connectDB, isDemo } from './db/client';
import { seedDatabase } from './seed/seedData';
import { initSocket } from './sockets/socketHandler';
import apiRoutes from './routes/apiRoutes';
import { isLive } from './config/live';
import { startReminders } from './controllers/reminderControllers';
import { startBookings } from './services/registration';
import { startDroppingUnpaid } from './controllers/bookingControllers';
import { startChapaChecks } from './controllers/chapaControllers';

const app = express();
const server = http.createServer(app);

const io = new SocketIOServer(server, {
  cors: {
    origin: '*',
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE']
  }
});

// Middleware
// Render passes requests on, so the caller's address is the last one it adds. Addresses the caller wrote are not believed.
if (isLive()) app.set('trust proxy', 1);
app.use(cors());
app.use(express.json());

// Routes
app.use('/api', apiRoutes);

app.get('/health', (req, res) => {
  res.json({ status: 'ok', system: 'MediCare HIMS API', timestamp: new Date() });
});

// Init Socket.IO
initSocket(io);

const PORT = process.env.PORT || 5000;

const startServer = async () => {
  try {
    // Nobody can sign in before the database answers, so no record can be lost while it starts.
    await connectDB();
    if (isDemo() || process.env.SEED_DEMO_DATA === 'true') await seedDatabase();
  } catch (error: any) {
    console.error('[Database] The server did not start:', error.cause?.message || error.message);
    process.exit(1);
  }
  server.listen(PORT, () => console.log(`MediCare server is running on port ${PORT}. Health check: http://localhost:${PORT}/health`));
  startReminders();
  startChapaChecks();
  startBookings();
  startDroppingUnpaid();
};

process.on('uncaughtException', (err) => {
  console.error('[Process] Uncaught Exception:', err);
});

process.on('unhandledRejection', (reason, promise) => {
  console.error('[Process] Unhandled Rejection at:', promise, 'reason:', reason);
});

startServer();
