import { MongoMemoryServer } from "mongodb-memory-server-core";
import mongoose from "mongoose";
import { connectDB } from "@/server/db";

let mongo: MongoMemoryServer | null = null;

export async function startDb() {
  mongo = await MongoMemoryServer.create();
  process.env.MONGODB_URI = mongo.getUri("cricket-auction-test");
  await connectDB();
  await Promise.all(Object.values(mongoose.models).map((m) => m.init()));
}

export async function stopDb() {
  await mongoose.disconnect();
  await mongo?.stop();
}

export async function clearDb() {
  const collections = await mongoose.connection.db!.collections();
  await Promise.all(collections.map((c) => c.deleteMany({})));
}
