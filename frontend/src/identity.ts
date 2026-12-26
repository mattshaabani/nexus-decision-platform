import type { UserManager } from "oidc-client-ts";

export type Session = {
  tenant_id: string;
  development: boolean;
  scopes: string[];
};

const authority = import.meta.env.VITE_OIDC_AUTHORITY?.trim();
const clientId = import.meta.env.VITE_OIDC_CLIENT_ID?.trim();
export const configured = Boolean(authority && clientId);
const callback = "/auth/callback";
const base = import.meta.env.VITE_API_BASE ?? "http://127.0.0.1:8000";
let manager: UserManager | undefined;
let bearer: string | undefined;

export function endSession() {
  bearer = undefined;
  window.location.replace("/");
}

// A tab restored by the browser may otherwise show the previous user's case.
window.addEventListener("pageshow", (event) => {
  if (event.persisted) window.location.reload();
});

export async function apiFetch(path: string, init?: RequestInit) {
  const headers = new Headers(init?.headers);
  if (init?.body) headers.set("Content-Type", "application/json");
  if (bearer) headers.set("Authorization", "Bearer " + bearer);
  const response = await fetch(base + path, {
    signal: AbortSignal.timeout(30000),
    ...init,
    headers,
    redirect: "error",
    cache: "no-store",
    credentials: "omit",
  });
  if (response.status === 401 && bearer && path !== "/session") endSession();
  return response;
}

export async function signIn() {
  if (!manager) throw new Error("Missing OIDC configuration");
  await manager.signinRedirect({ state: { path: window.location.pathname } });
}

async function initialize(): Promise<Session | null> {
  const isCallback = window.location.pathname === callback;
  const url = window.location.href;
  if (isCallback) history.replaceState(null, "", "/");
  if (authority || clientId) {
    const target = new URL(base, window.location.origin);
    if (
      !configured ||
      new URL(authority).protocol !== "https:" ||
      (target.protocol !== "https:" &&
        !["localhost", "127.0.0.1"].includes(target.hostname))
    )
      throw new Error("Invalid sign-in configuration");
    const { UserManager, WebStorageStateStore, InMemoryWebStorage } =
      await import("oidc-client-ts");
    manager = new UserManager({
      authority,
      client_id: clientId,
      redirect_uri: window.location.origin + callback,
      response_type: "code",
      disablePKCE: false,
      automaticSilentRenew: false,
      scope: import.meta.env.VITE_OIDC_SCOPE || "openid",
      stateStore: new WebStorageStateStore({ store: window.sessionStorage }),
      userStore: new WebStorageStateStore({ store: new InMemoryWebStorage() }),
    });
    if (!isCallback) return null;
    const user = await manager.signinRedirectCallback(url);
    if (!user.access_token || !user.expires_at || user.expired)
      throw new Error("A time-limited session is required");
    bearer = user.access_token;
    manager.events.addAccessTokenExpired(endSession);
    const path = (user.state as { path?: string } | undefined)?.path;
    if (
      path &&
      /^\/(apply|applications|decisioning|models|monitoring|policy|fpa|decisions\/[a-zA-Z0-9-]+)$/.test(
        path,
      )
    ) {
      history.replaceState(null, "", path);
    }
  }
  const response = await apiFetch("/session", {
    signal: AbortSignal.timeout(10000),
  });
  if (!response.ok) throw new Error("Cannot verify browser identity");
  const session: Session = await response.json();
  if (
    session.development !== !configured ||
    !Array.isArray(session.scopes) ||
    !session.scopes.every((s) => typeof s === "string") ||
    typeof session.tenant_id !== "string" ||
    !session.tenant_id.trim()
  )
    throw new Error("Browser and API identity modes differ");
  return session;
}

// A redirect response can only be consumed once, including under React StrictMode.
export const initialSession = initialize().catch(() => {
  bearer = undefined;
  return "error" as const;
});
