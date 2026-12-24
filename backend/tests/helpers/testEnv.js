import { MongoMemoryServer } from 'mongodb-memory-server';
import { connectDB, disconnectDB } from '../../src/config/db.js';
import { seedAdminUser, ensureDemoMatch } from '../../src/services/seedService.js';

let mongod = null;

export async function startTestDB() {
  process.env.NODE_ENV = 'test';
  mongod = await MongoMemoryServer.create();
  const uri = mongod.getUri();
  await connectDB(uri);
  await seedAdminUser();
  await ensureDemoMatch('demo');
  return uri;
}

export async function stopTestDB() {
  await disconnectDB();
  if (mongod) {
    await mongod.stop();
    mongod = null;
  }
}
