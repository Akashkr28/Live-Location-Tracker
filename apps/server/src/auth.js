import { createRemoteJWKSet, jwtVerify } from "jose";
import { config } from "./config.js";

let jwks;

function getJwks() {
  if (!jwks) {
    const issuerUrl = new URL(config.oidcIssuer);
    jwks = createRemoteJWKSet(
      new URL("protocol/openid-connect/certs", `${issuerUrl.origin}${issuerUrl.pathname}/`)
    );
  }

  return jwks;
}

export async function verifyAccessToken(token) {
  const { payload } = await jwtVerify(token, getJwks(), {
    issuer: config.oidcIssuer,
    audience: config.oidcAudience
  });

  return {
    id: payload.sub,
    name: payload.name || payload.preferred_username || payload.email || "Authenticated user",
    email: payload.email || null
  };
}

export async function socketAuthMiddleware(socket, next) {
  try {
    const token = socket.handshake.auth?.token;
    if (!token) {
      return next(new Error("Authentication token is required."));
    }

    socket.user = await verifyAccessToken(token);
    return next();
  } catch (error) {
    return next(new Error(`Authentication failed: ${error.message}`));
  }
}
