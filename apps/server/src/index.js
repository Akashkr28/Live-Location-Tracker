import http from "node:http";
import cors from "cors";
import express from "express";
import { Server } from "socket.io";
import { assertConfig, config } from "./config.js";
import { ensureLocationTopic, producer } from "./kafka.js";
import { socketAuthMiddleware } from "./auth.js";
import { registerSocketHandlers, startBroadcastConsumer } from "./socket.js";

assertConfig();

const app = express();
app.use(cors({ origin: config.clientOrigin }));
app.use(express.json());

app.get("/health", (_req, res) => {
  res.json({ ok: true, service: "live-location-server" });
});

const httpServer = http.createServer(app);
const io = new Server(httpServer, {
  cors: {
    origin: config.clientOrigin,
    methods: ["GET", "POST"]
  }
});

io.use(socketAuthMiddleware);
registerSocketHandlers(io);

await ensureLocationTopic();
await producer.connect();
await startBroadcastConsumer(io);

httpServer.listen(config.port, () => {
  console.log(`Socket/API server listening on http://localhost:${config.port}`);
});

async function shutdown() {
  console.log("Shutting down server...");
  io.close();
  await producer.disconnect();
  process.exit(0);
}

process.on("SIGTERM", shutdown);
process.on("SIGINT", shutdown);
