import React from "react";
import { LogIn, LogOut, MapPin, Radio, ShieldCheck, UserPlus, Users } from "lucide-react";
import { TrackerMap } from "./components/TrackerMap";
import { useAuth } from "./hooks/useAuth";
import { useLiveLocationSocket } from "./hooks/useLiveLocationSocket";
import "./styles.css";

function StatusPill({ label, value }) {
  return (
    <div className="status-pill">
      <span>{label}</span>
      <strong>{value}</strong>
    </div>
  );
}

export default function App() {
  const { user, loading, login, register, logout } = useAuth();
  const { connectionState, locationPermission, people } = useLiveLocationSocket(user);
  const profile = user?.profile;

  if (loading) {
    return <main className="shell loading">Preparing secure session...</main>;
  }

  if (!user) {
    return (
      <main className="auth-screen">
        <section className="auth-panel">
          <ShieldCheck size={34} />
          <h1>Live Location Tracker</h1>
          <p>Create an account or sign in with OIDC to share your location and watch users move in real time.</p>
          <div className="auth-actions">
            <button className="primary-button" onClick={login}>
              <LogIn size={18} />
              Sign in
            </button>
            <button className="secondary-button" onClick={register}>
              <UserPlus size={18} />
              Create account
            </button>
          </div>
        </section>
      </main>
    );
  }

  return (
    <main className="app-shell">
      <aside className="sidebar">
        <div className="brand">
          <MapPin size={28} />
          <div>
            <h1>Live Location Tracker</h1>
            <p>{profile?.name || profile?.preferred_username || "Authenticated user"}</p>
          </div>
        </div>

        <div className="status-grid">
          <StatusPill label="Socket" value={connectionState} />
          <StatusPill label="Location" value={locationPermission} />
          <StatusPill label="Users" value={people.length} />
        </div>

        <section className="people-list">
          <div className="section-title">
            <Users size={18} />
            <h2>Active users</h2>
          </div>
          {people.length === 0 ? (
            <p className="empty-state">Waiting for location updates...</p>
          ) : (
            people.map((person) => (
              <article key={person.userId} className="person-row">
                <span className={person.userId === profile?.sub ? "avatar current" : "avatar"}>
                  {(person.userName || "U").slice(0, 1).toUpperCase()}
                </span>
                <div>
                  <strong>{person.userId === profile?.sub ? "You" : person.userName}</strong>
                  <p>{person.lastSeenAt ? new Date(person.lastSeenAt).toLocaleTimeString() : "Online"}</p>
                </div>
              </article>
            ))
          )}
        </section>

        <div className="sidebar-footer">
          <div className="stream-note">
            <Radio size={16} />
            <span>Socket events are published to Kafka before broadcast.</span>
          </div>
          <button className="ghost-button" onClick={logout}>
            <LogOut size={18} />
            Sign out
          </button>
        </div>
      </aside>

      <section className="map-stage">
        <TrackerMap people={people} currentUserId={profile?.sub} />
      </section>
    </main>
  );
}
