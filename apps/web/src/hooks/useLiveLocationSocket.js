import { useEffect, useRef, useState } from "react";
import { io } from "socket.io-client";

const intervalMs = Number(import.meta.env.VITE_LOCATION_INTERVAL_MS || 5000);

function toLocationPayload(position) {
  return {
    eventId: crypto.randomUUID(),
    latitude: position.coords.latitude,
    longitude: position.coords.longitude,
    accuracy: position.coords.accuracy,
    heading: position.coords.heading,
    speed: position.coords.speed,
    clientTimestamp: new Date(position.timestamp).toISOString()
  };
}

export function useLiveLocationSocket(user) {
  const [connectionState, setConnectionState] = useState("idle");
  const [locationPermission, setLocationPermission] = useState("unknown");
  const [people, setPeople] = useState(new Map());
  const socketRef = useRef(null);
  const watchIdRef = useRef(null);
  const lastSentAtRef = useRef(0);

  useEffect(() => {
    if (!user?.access_token) return undefined;

    const socket = io(import.meta.env.VITE_SOCKET_URL, {
      auth: { token: user.access_token },
      transports: ["websocket"]
    });

    socketRef.current = socket;
    setConnectionState("connecting");

    socket.on("connect", () => setConnectionState("connected"));
    socket.on("disconnect", () => setConnectionState("disconnected"));
    socket.on("connect_error", (error) => setConnectionState(`error: ${error.message}`));

    socket.on("presence.snapshot", (users) => {
      setPeople(new Map(users.map((item) => [item.userId, item])));
    });

    socket.on("presence.online", (person) => {
      setPeople((current) => new Map(current).set(person.userId, person));
    });

    socket.on("presence.offline", ({ userId }) => {
      setPeople((current) => {
        const next = new Map(current);
        next.delete(userId);
        return next;
      });
    });

    socket.on("presence.stale", ({ userId }) => {
      setPeople((current) => {
        const next = new Map(current);
        next.delete(userId);
        return next;
      });
    });

    socket.on("location:broadcast", (event) => {
      setPeople((current) => {
        const next = new Map(current);
        next.set(event.userId, {
          userId: event.userId,
          userName: event.userName,
          latitude: event.latitude,
          longitude: event.longitude,
          accuracy: event.accuracy,
          lastSeenAt: event.serverTimestamp
        });
        return next;
      });
    });

    if ("geolocation" in navigator) {
      watchIdRef.current = navigator.geolocation.watchPosition(
        (position) => {
          setLocationPermission("granted");
          const now = Date.now();
          if (now - lastSentAtRef.current < intervalMs) return;
          lastSentAtRef.current = now;
          socket.emit("location:update", toLocationPayload(position));
        },
        () => setLocationPermission("denied"),
        { enableHighAccuracy: true, maximumAge: 2000, timeout: 10000 }
      );
    } else {
      setLocationPermission("unsupported");
    }

    return () => {
      if (watchIdRef.current != null) {
        navigator.geolocation.clearWatch(watchIdRef.current);
      }
      socket.disconnect();
      socketRef.current = null;
    };
  }, [user?.access_token]);

  return { connectionState, locationPermission, people: [...people.values()] };
}
