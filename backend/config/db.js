const dns = require('dns');
const mongoose = require('mongoose');

let memoryServer = null;

/**
 * Ensures SRV DNS lookups succeed for mongodb+srv:// URIs on Windows environments
 * where the default local DNS resolver may return ECONNREFUSED.
 */
async function ensureSrvResolution(uri) {
  if (!uri.startsWith('mongodb+srv://')) return;

  const withoutScheme = uri.slice('mongodb+srv://'.length);
  const hostPart = withoutScheme.includes('@')
    ? withoutScheme.split('@')[1].split('/')[0].split('?')[0]
    : withoutScheme.split('/')[0].split('?')[0];

  if (!hostPart) return;

  try {
    await dns.promises.resolveSrv(`_mongodb._tcp.${hostPart}`);
  } catch (err) {
    if (err.code === 'ECONNREFUSED' || err.code === 'ETIMEOUT') {
      dns.setServers(['8.8.8.8', '1.1.1.1']);
    }
  }
}

/**
 * Establishes a MongoDB connection using Mongoose.
 * Uses MongoMemoryServer only when USE_MEMORY_DB=true is explicitly set.
 *
 * @param {string} [uri] - Optional override URI.
 * @returns {Promise<typeof mongoose>}
 */
async function connectDatabase(uri = process.env.MONGODB_URI) {
  mongoose.set('strictQuery', true);

  if (process.env.USE_MEMORY_DB === 'true') {
    const { MongoMemoryServer } = require('mongodb-memory-server');
    memoryServer = await MongoMemoryServer.create();
    const memoryUri = memoryServer.getUri('deployguard');
    return mongoose.connect(memoryUri);
  }

  if (!uri) {
    throw new Error(
      'MONGODB_URI is not defined. Please set it in backend/.env before starting the server.'
    );
  }

  await ensureSrvResolution(uri);
  return mongoose.connect(uri, { serverSelectionTimeoutMS: 20000 });
}

/**
 * Gracefully closes the active Mongoose connection (and stops memoryServer if used).
 */
async function disconnectDatabase() {
  if (mongoose.connection.readyState !== 0) {
    await mongoose.disconnect();
  }
  if (memoryServer) {
    await memoryServer.stop();
    memoryServer = null;
  }
}

module.exports = {
  connectDatabase,
  disconnectDatabase,
};
