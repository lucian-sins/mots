/** Notifications on this browser: asking, turning on and off, and keeping the server up to date. Browser only. */

/** Whose notifications were turned on here (the opaque id of the account). A cookie: signing out empties the storage. */
const DEVICE_COOKIE = "push_device";
export const NOTIFY_CARD_COOKIE = "notify_card";
const SYNCED = "mots-push-synced";

export type PushState = "unsupported" | "install" | "denied" | "off" | "on";

const uid = () => document.body.dataset.uid ?? "";
const cookie = (name: string) => document.cookie.split("; ").find((part) => part.startsWith(`${name}=`))?.slice(name.length + 1) ?? "";
export const setCookie = (name: string, value: string) => {
  document.cookie = `${name}=${value}; path=/; max-age=${value ? 31_536_000 : 0}; samesite=lax`;
};
export const notifyCardClosed = () => cookie(NOTIFY_CARD_COOKIE) === "off";

const supported = () => "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;

/** An iPhone only offers notifications to the installed app: there, installing comes first. */
const mustInstall = () =>
  (/iPhone|iPad|iPod/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1)) &&
  !matchMedia("(display-mode: standalone)").matches;

export function pushState(): PushState {
  if (!supported()) return mustInstall() ? "install" : "unsupported";
  if (Notification.permission === "denied") return "denied";
  return Notification.permission === "granted" && uid() !== "" && cookie(DEVICE_COOKIE) === uid() ? "on" : "off";
}

async function post(body: object): Promise<boolean> {
  try {
    return (await fetch("/api/push", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) })).ok;
  } catch {
    return false;
  }
}

function toBytes(key: string): Uint8Array<ArrayBuffer> {
  const raw = atob(key.replace(/-/g, "+").replace(/_/g, "/"));
  const out = new Uint8Array(new ArrayBuffer(raw.length));
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
  return out;
}

async function subscribe(): Promise<boolean> {
  const registration = await navigator.serviceWorker.ready;
  let subscription = await registration.pushManager.getSubscription();
  if (!subscription) {
    const { key } = (await (await fetch("/api/push")).json()) as { key: string };
    subscription = await registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: toBytes(key) });
  }
  const { endpoint, keys } = subscription.toJSON();
  return post({ op: "on", endpoint, p256dh: keys?.p256dh, auth: keys?.auth });
}

/** Call it straight from the tap: Safari only shows its question then. */
export async function turnOn(): Promise<PushState | "failed"> {
  if ((await Notification.requestPermission()) !== "granted") return pushState();
  try {
    if (!(await subscribe())) return "failed";
  } catch {
    return "failed";
  }
  setCookie(DEVICE_COOKIE, uid());
  return "on";
}

export async function turnOff(): Promise<void> {
  setCookie(DEVICE_COOKIE, "");
  try {
    const subscription = await (await navigator.serviceWorker.ready).pushManager.getSubscription();
    if (!subscription) return;
    await post({ op: "off", endpoint: subscription.endpoint });
    await subscription.unsubscribe();
  } catch {
    // The cookie is gone: it is off here, and the server forgets the browser at its next message.
  }
}

/** Once per visit: a new sign-in, an address the browser has changed or another time zone reach the server. */
export async function keepPush(): Promise<void> {
  try {
    if (!uid()) return sessionStorage.removeItem(SYNCED);
    if (sessionStorage.getItem(SYNCED) === uid() || pushState() !== "on") return;
    if (await subscribe()) sessionStorage.setItem(SYNCED, uid());
  } catch {
    // The next visit tries again.
  }
}
