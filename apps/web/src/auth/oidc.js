import { UserManager, WebStorageStateStore } from "oidc-client-ts";

const authority =
  import.meta.env.VITE_OIDC_AUTHORITY || "http://localhost:8080/realms/live-location";
const clientId = import.meta.env.VITE_OIDC_CLIENT_ID || "live-location-web";
const redirectUri = import.meta.env.VITE_OIDC_REDIRECT_URI || window.location.origin;

export const userManager = new UserManager({
  authority,
  client_id: clientId,
  redirect_uri: redirectUri,
  post_logout_redirect_uri:
    import.meta.env.VITE_OIDC_POST_LOGOUT_REDIRECT_URI || window.location.origin,
  response_type: "code",
  scope: "openid profile email",
  userStore: new WebStorageStateStore({ store: window.localStorage })
});
