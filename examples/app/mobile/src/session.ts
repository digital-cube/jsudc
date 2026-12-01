import { getUdcStorage } from "@jsudc/react/headless";
import { useCallback, useSyncExternalStore } from "react";

/*
 * What the app plays and where it connects: the demo user (sent as `x-demo-user` on every
 * request, as the web's header switcher does) and the backend's origin. Both are kept in the
 * library's storage seam, the hydrated AsyncStorage, under keys that start with `udc` (only
 * those are hydrated). Read them after the storage is hydrated: `initSession()` in the root
 * layout, before the first screen.
 */

export const DEMO_USERS = ["ana", "marko", "jelena"] as const;
export type DemoUserId = (typeof DEMO_USERS)[number];
export type DemoUserChoice = DemoUserId | "none";
export const DEMO_USER_CHOICES: readonly DemoUserChoice[] = [...DEMO_USERS, "none"];

export const DEMO_USER_HEADER = "x-demo-user";
export const DEMO_USER_KEY = "udc-example:demo-user";
export const BACKEND_URL_KEY = "udc-example:backend-url";

/** The released app's backend: the public demo. */
export const PUBLIC_BACKEND = "https://examples.jsudc.dev";

const isDemoUserChoice = (v: unknown): v is DemoUserChoice =>
  v === "none" || DEMO_USERS.includes(v as DemoUserId);

/**
 * The origin the app calls unless Settings has another: `EXPO_PUBLIC_UDC_URL` (inlined by Metro
 * when it bundles), else the local backend in a development build (reached through
 * `adb reverse tcp:5100 tcp:5100` on Android), else the public demo.
 */
export function defaultBackendUrl(env: string | undefined, dev: boolean): string {
  const fromEnv = env?.trim();
  if (fromEnv) return stripSlash(fromEnv);
  return dev ? "http://localhost:5100" : PUBLIC_BACKEND;
}

/** An origin as typed: trimmed, without trailing slashes; `null` when it is not http(s). */
export function normalizeBackendUrl(input: string): string | null {
  const v = stripSlash(input.trim());
  return /^https?:\/\/[^\s/]+(\/\S*)?$/i.test(v) ? v : null;
}

const stripSlash = (s: string) => s.replace(/\/+$/, "");

const DEFAULT_BACKEND = defaultBackendUrl(
  process.env.EXPO_PUBLIC_UDC_URL,
  typeof __DEV__ === "boolean" ? __DEV__ : false,
);

interface Session {
  user: DemoUserChoice;
  backendUrl: string;
}

let session: Session = { user: "ana", backendUrl: DEFAULT_BACKEND };
const listeners = new Set<() => void>();

function emit(next: Session) {
  session = next;
  for (const l of listeners) l();
}

/** Reads the stored choices; call once the storage is hydrated. */
export function initSession(): void {
  const store = getUdcStorage();
  const user = store.get(DEMO_USER_KEY);
  const url = store.get(BACKEND_URL_KEY);
  session = {
    user: isDemoUserChoice(user) ? user : "ana",
    backendUrl: (url && normalizeBackendUrl(url)) || DEFAULT_BACKEND,
  };
}

export function getDefaultBackendUrl(): string {
  return DEFAULT_BACKEND;
}

export function getDemoUser(): DemoUserChoice {
  return session.user;
}

export function setDemoUser(user: DemoUserChoice): void {
  if (user === session.user) return;
  getUdcStorage().set(DEMO_USER_KEY, user);
  emit({ ...session, user });
}

/** Stores an origin (`null`: back to the default). */
export function setBackendUrl(url: string | null): void {
  const next = url ?? DEFAULT_BACKEND;
  getUdcStorage().set(BACKEND_URL_KEY, url ?? "");
  if (next !== session.backendUrl) emit({ ...session, backendUrl: next });
}

export function subscribeSession(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** The UdcClient's `headers`: read before every request, so a switch needs no new client. */
export function demoUserHeaders(): Record<string, string> {
  return session.user === "none" ? {} : { [DEMO_USER_HEADER]: session.user };
}

export function useDemoUser(): [DemoUserChoice, (user: DemoUserChoice) => void] {
  const user = useSyncExternalStore(subscribeSession, getDemoUser);
  return [user, useCallback(setDemoUser, [])];
}

export function useBackendUrl(): string {
  return useSyncExternalStore(subscribeSession, () => session.backendUrl);
}

/*
 * "Not signed in": what the mailbox answers without a demo user (forbidden, reason
 * unauthenticated). The query client's `onUnauthenticated` reports it here (app/_layout.tsx), as
 * the web's lights up its user switcher; Settings then says so beside Nobody. Picking a user
 * clears it.
 */
let signedOut = false;
const signedOutListeners = new Set<() => void>();

function setSignedOut(next: boolean) {
  if (next === signedOut) return;
  signedOut = next;
  for (const l of signedOutListeners) l();
}

/** The query client's `onUnauthenticated`. */
export function markSignedOut(): void {
  setSignedOut(true);
}

listeners.add(() => setSignedOut(false));

function subscribeSignedOut(listener: () => void): () => void {
  signedOutListeners.add(listener);
  return () => {
    signedOutListeners.delete(listener);
  };
}

/** True after the server said "not signed in", until another user is picked. */
export function useSignedOut(): boolean {
  return useSyncExternalStore(subscribeSignedOut, () => signedOut);
}
