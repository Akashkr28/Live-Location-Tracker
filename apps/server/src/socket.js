import { createLocationEvent, normalizeLocationPayload, SeenEventCache } from "@live-location/shared";
import { config } from "./config.js";
import { createConsumer, publishLocationEvent } from "./kafka.js";

const activeUsers = new Map();
const seenEvents = new SeenEventCache();

function publicUser(user, socketId) {
  return {
    userId: user.id,
    userName: user.name,
    socketId,
    lastSeenAt: new Date().toISOString()
  };
}

export function registerSocketHandlers(io) {
  io.on("connection", (socket) => {
    const user = socket.user;
    activeUsers.set(user.id, publicUser(user, socket.id));
    socket.emit("presence.snapshot", [...activeUsers.values()]);
    socket.broadcast.emit("presence.online", activeUsers.get(user.id));

    socket.on("location:update", async (payload, ack) => {
      const normalized = normalizeLocationPayload(payload);
      if (!normalized.ok) {
        ack?.({ ok: false, error: normalized.error });
        socket.emit("location:error", { message: normalized.error });
        return;
      }

      try {
        const event = createLocationEvent({
          user,
          location: normalized.value,
          eventId: payload?.eventId
        });

        if (seenEvents.has(event.eventId)) {
          ack?.({ ok: true, duplicate: true });
          return;
        }

        seenEvents.add(event.eventId);
        activeUsers.set(user.id, {
          ...publicUser(user, socket.id),
          latitude: event.latitude,
          longitude: event.longitude,
          lastSeenAt: event.serverTimestamp
        });

        await publishLocationEvent(event);
        ack?.({ ok: true, eventId: event.eventId });
      } catch (error) {
        ack?.({ ok: false, error: "Location could not be published." });
        socket.emit("location:error", { message: error.message });
      }
    });

    socket.on("disconnect", () => {
      activeUsers.delete(user.id);
      socket.broadcast.emit("presence.offline", {
        userId: user.id,
        userName: user.name,
        disconnectedAt: new Date().toISOString()
      });
    });
  });
}

export async function startBroadcastConsumer(io) {
  const consumer = createConsumer("socket-broadcaster");
  await consumer.connect();
  await consumer.subscribe({ topic: config.topic, fromBeginning: false });

  await consumer.run({
    eachMessage: async ({ message }) => {
      const event = JSON.parse(message.value.toString());
      if (seenEvents.has(`broadcast:${event.eventId}`)) return;
      seenEvents.add(`broadcast:${event.eventId}`);

      activeUsers.set(event.userId, {
        userId: event.userId,
        userName: event.userName,
        latitude: event.latitude,
        longitude: event.longitude,
        lastSeenAt: event.serverTimestamp
      });

      io.emit("location:broadcast", event);
    }
  });

  setInterval(() => {
    const cutoff = Date.now() - config.staleUserMs;
    for (const [userId, user] of activeUsers.entries()) {
      if (new Date(user.lastSeenAt).getTime() < cutoff) {
        activeUsers.delete(userId);
        io.emit("presence.stale", { userId, userName: user.userName });
      }
    }
  }, Math.max(5000, Math.floor(config.staleUserMs / 2)));
}
