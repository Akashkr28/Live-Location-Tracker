import dotenv from "dotenv";

dotenv.config();

export const config = {
  port: Number(process.env.PORT || 4000),
  clientOrigin: process.env.CLIENT_ORIGIN || "http://localhost:5173",
  kafkaBrokers: (process.env.KAFKA_BROKERS || "localhost:9092").split(","),
  kafkaClientId: process.env.KAFKA_CLIENT_ID || "live-location-tracker",
  topic: process.env.KAFKA_LOCATION_TOPIC || "location-updates",
  oidcIssuer: process.env.OIDC_ISSUER,
  oidcAudience: process.env.OIDC_AUDIENCE || "live-location-api",
  staleUserMs: Number(process.env.STALE_USER_MS || 30000)
};

export function assertConfig() {
  const missing = [];
  if (!config.oidcIssuer) missing.push("OIDC_ISSUER");
  if (missing.length > 0) {
    throw new Error(`Missing required environment variables: ${missing.join(", ")}`);
  }
}
