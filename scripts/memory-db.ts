/**
 * Throwaway local MongoDB for trying the app without installing MongoDB.
 *   npm run db:memory      → mongodb://127.0.0.1:27017/cricket-auction
 * Data lives only while this process runs. Use Atlas or a real mongod for anything you want to keep.
 */
import { MongoMemoryServer } from "mongodb-memory-server-core";

async function main() {
  const port = Number(process.env.MEMORY_DB_PORT ?? 27017);
  const server = await MongoMemoryServer.create({ instance: { port, ip: "127.0.0.1" } });
  console.log(`In-memory MongoDB running at ${server.getUri("cricket-auction")} (Ctrl+C to stop — data is discarded)`);
  const stop = async () => {
    await server.stop();
    process.exit(0);
  };
  process.on("SIGINT", stop);
  process.on("SIGTERM", stop);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
