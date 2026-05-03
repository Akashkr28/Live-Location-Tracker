import { useCallback, useEffect, useState } from "react";
import { userManager } from "../auth/oidc";

let signinCallbackPromise;

export function useAuth() {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let mounted = true;

    async function loadUser() {
      try {
        if (window.location.search.includes("code=") && window.location.search.includes("state=")) {
          signinCallbackPromise ||= userManager.signinRedirectCallback();
          const callbackUser = await signinCallbackPromise;
          window.history.replaceState({}, document.title, window.location.pathname);
          if (mounted) setUser(callbackUser);
          return;
        }

        const storedUser = await userManager.getUser();
        if (mounted) setUser(storedUser && !storedUser.expired ? storedUser : null);
      } finally {
        if (mounted) setLoading(false);
      }
    }

    loadUser();
    const onLoaded = (nextUser) => setUser(nextUser);
    const onUnloaded = () => setUser(null);
    userManager.events.addUserLoaded(onLoaded);
    userManager.events.addUserUnloaded(onUnloaded);

    return () => {
      mounted = false;
      userManager.events.removeUserLoaded(onLoaded);
      userManager.events.removeUserUnloaded(onUnloaded);
    };
  }, []);

  const login = useCallback(() => userManager.signinRedirect(), []);
  const register = useCallback(
    () =>
      userManager.signinRedirect({
        extraQueryParams: { kc_action: "register" }
      }),
    []
  );
  const logout = useCallback(() => userManager.signoutRedirect(), []);

  return { user, loading, login, register, logout };
}
