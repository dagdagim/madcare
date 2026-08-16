import mongoose from 'mongoose';

export const connectDB = async (): Promise<string | null> => {
  const mongoUri = process.env.MONGODB_URI || 'mongodb+srv://dagimbekele_db_user:zjskdnkn2r2q8y3E@cluster0.r0ggeeg.mongodb.net/medicare_db?retryWrites=true&w=majority';

  try {
    await mongoose.connect(mongoUri, {
      serverSelectionTimeoutMS: 5000,
      socketTimeoutMS: 10000,
    });
    console.log(`[Database] Successfully connected to MongoDB Atlas Cloud Database!`);
    return mongoUri;
  } catch (error) {
    console.warn('[Database] MongoDB Atlas connection unavailable, operating on in-memory store:', (error as any)?.message || error);
    return null;
  }
};

export const closeDB = async () => {
  if (mongoose.connection.readyState !== 0) {
    await mongoose.disconnect();
  }
};
