import React, { useEffect } from "react";
import { Circle, MapContainer, Marker, Popup, TileLayer, useMap } from "react-leaflet";
import L from "leaflet";
import "leaflet/dist/leaflet.css";

const defaultCenter = [28.6139, 77.209];

function markerIcon(isCurrentUser) {
  return L.divIcon({
    className: "person-marker",
    html: `<span class="${isCurrentUser ? "marker-dot current" : "marker-dot"}"></span>`,
    iconSize: [22, 22],
    iconAnchor: [11, 11]
  });
}

function MapFocus({ people }) {
  const map = useMap();

  useEffect(() => {
    if (people.length === 1) {
      map.setView([people[0].latitude, people[0].longitude], Math.max(map.getZoom(), 15));
    }
  }, [map, people]);

  return null;
}

export function TrackerMap({ people, currentUserId }) {
  const visiblePeople = people.filter(
    (person) => Number.isFinite(person.latitude) && Number.isFinite(person.longitude)
  );
  const center = visiblePeople[0]
    ? [visiblePeople[0].latitude, visiblePeople[0].longitude]
    : defaultCenter;

  return (
    <MapContainer center={center} zoom={13} className="tracker-map" scrollWheelZoom>
      <TileLayer
        attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
        url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
      />
      <MapFocus people={visiblePeople} />
      {visiblePeople.map((person) => {
        const isCurrentUser = person.userId === currentUserId;
        return (
          <Marker
            key={person.userId}
            position={[person.latitude, person.longitude]}
            icon={markerIcon(isCurrentUser)}
          >
            <Popup>
              <strong>{isCurrentUser ? "You" : person.userName}</strong>
              <br />
              Accuracy: {Math.round(person.accuracy || 0)}m
              <br />
              Last seen: {new Date(person.lastSeenAt).toLocaleTimeString()}
            </Popup>
            {person.accuracy ? (
              <Circle
                center={[person.latitude, person.longitude]}
                radius={person.accuracy}
                pathOptions={{ color: isCurrentUser ? "#0f766e" : "#2563eb", weight: 1 }}
              />
            ) : null}
          </Marker>
        );
      })}
    </MapContainer>
  );
}
