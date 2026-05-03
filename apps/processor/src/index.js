import fs from "node:fs/promises";
import path from "node:path";
import dotenv from "dotenv";
import { Kafka, logLevel } from "kafkajs";
import { SeenEventCache } from "@live-location/shared";

dotenv.config();

const topic = process.env.KAFKA_LOCATION_TOPIC || "location-updates";
const historyPath = process.env.HISTORY_STORE_PATH || "./data/location-history.jsonl";
const seenEvents = new SeenEventCache(10000);

const kafka = new Kafka({
  clientId: `${process.env.KAFKA_CLIENT_ID || "live-location-tracker"}-processor`,
  brokers: (process.env.KAFKA_BROKERS || "localhost:9092").split(","),
  logLevel: logLevel.INFO
});

const admin = kafka.admin();
const consumer = kafka.consumer({ groupId: "location-history-writer" });

async function appendHistory(event) {
  await fs.mkdir(path.dirname(historyPath), { recursive: true });
  await fs.appendFile(
    historyPath,
    `${JSON.stringify({
      eventId: event.eventId,
      userId: event.userId,
      userName: event.userName,
      latitude: event.latitude,
      longitude: event.longitude,
      accuracy: event.accuracy,
      serverTimestamp: event.serverTimestamp,
      persistedAt: new Date().toISOString()
    })}\n`
  );
}

await admin.connect();
try {
  await admin.createTopics({
    waitForLeaders: true,
    topics: [{ topic, numPartitions: 1, replicationFactor: 1 }]
  });
} finally {
  await admin.disconnect();
}

await consumer.connect();
await consumer.subscribe({ topic, fromBeginning: false });

await consumer.run({
  eachMessage: async ({ message }) => {
    const event = JSON.parse(message.value.toString());

    if (!event.eventId || seenEvents.has(event.eventId)) {
      return;
    }

    seenEvents.add(event.eventId);
    await appendHistory(event);
    console.log(`Stored location event ${event.eventId} for ${event.userId}`);
  }
});

async function shutdown() {
  console.log("Shutting down processor...");
  await consumer.disconnect();
  process.exit(0);
}

process.on("SIGTERM", shutdown);
process.on("SIGINT", shutdown);
