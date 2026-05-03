import { Kafka, logLevel } from "kafkajs";
import { config } from "./config.js";

export const kafka = new Kafka({
  clientId: config.kafkaClientId,
  brokers: config.kafkaBrokers,
  logLevel: logLevel.INFO
});

export const producer = kafka.producer();
export const admin = kafka.admin();

export function createConsumer(groupId) {
  return kafka.consumer({ groupId });
}

export async function publishLocationEvent(event) {
  await producer.send({
    topic: config.topic,
    messages: [
      {
        key: event.userId,
        value: JSON.stringify(event),
        headers: {
          eventId: event.eventId,
          eventType: event.type
        }
      }
    ]
  });
}

export async function ensureLocationTopic() {
  await admin.connect();
  try {
    await admin.createTopics({
      waitForLeaders: true,
      topics: [
        {
          topic: config.topic,
          numPartitions: 1,
          replicationFactor: 1
        }
      ]
    });
  } finally {
    await admin.disconnect();
  }
}
