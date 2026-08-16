import express from 'express';
import http from 'http';
import { Server as SocketIOServer } from 'socket.io';
import cors from 'cors';
import dotenv from 'dotenv';
import { connectDB } from './config/db';
import { seedDatabase } from './seed/seedData';
import { initSocket } from './sockets/socketHandler';
import apiRoutes from './routes/apiRoutes';

dotenv.config();

const app = express();
const server = http.createServer(app);

const io = new SocketIOServer(server, {
  cors: {
    origin: '*',
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE']
  }
});

// Middleware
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
    // Start listening on port immediately
    server.listen(PORT, async () => {
      console.log(`=======================================================`);
      console.log(`   MediCare HIMS API Server running on port ${PORT}`);
      console.log(`   Health Check: http://localhost:${PORT}/health`);
      console.log(`=======================================================`);

      // Connect to MongoDB Atlas & seed initial data safely
      try {
        const connected = await connectDB();
        if (connected) {
          await seedDatabase();
        }
      } catch (dbErr) {
        console.warn('[Database] Initial connection error, continuing on in-memory store:', dbErr);
      }
    });
  } catch (error) {
    console.error('Failed to start MediCare server:', error);
    process.exit(1);
  }
};

startServer();
