export const LOCATION_TOPIC = process.env.KAFKA_LOCATION_TOPIC || "location-updates";

export function isValidCoordinate(latitude, longitude) {
  return (
    Number.isFinite(latitude) &&
    Number.isFinite(longitude) &&
    latitude >= -90 &&
    latitude <= 90 &&
    longitude >= -180 &&
    longitude <= 180
  );
}

export function normalizeLocationPayload(payload) {
  const latitude = Number(payload?.latitude);
  const longitude = Number(payload?.longitude);
  const accuracy = payload?.accuracy == null ? null : Number(payload.accuracy);
  const heading = payload?.heading == null ? null : Number(payload.heading);
  const speed = payload?.speed == null ? null : Number(payload.speed);

  if (!isValidCoordinate(latitude, longitude)) {
    return { ok: false, error: "Latitude and longitude must be valid coordinates." };
  }

  return {
    ok: true,
    value: {
      latitude,
      longitude,
      accuracy: Number.isFinite(accuracy) ? accuracy : null,
      heading: Number.isFinite(heading) ? heading : null,
      speed: Number.isFinite(speed) ? speed : null,
      clientTimestamp: payload?.clientTimestamp || null
    }
  };
}

export function createLocationEvent({ user, location, eventId = crypto.randomUUID() }) {
  return {
    eventId,
    type: "location.updated",
    userId: user.id,
    userName: user.name,
    latitude: location.latitude,
    longitude: location.longitude,
    accuracy: location.accuracy,
    heading: location.heading,
    speed: location.speed,
    clientTimestamp: location.clientTimestamp,
    serverTimestamp: new Date().toISOString()
  };
}

export class SeenEventCache {
  constructor(limit = 5000) {
    this.limit = limit;
    this.ids = new Map();
  }

  has(id) {
    return this.ids.has(id);
  }

  add(id) {
    this.ids.set(id, Date.now());
    if (this.ids.size > this.limit) {
      const oldest = this.ids.keys().next().value;
      this.ids.delete(oldest);
    }
  }
}
