import API from "../services/api.js";

/*
 * First-party visit tracking for the admin "Site Visitors" page and lead source.
 * - visitorId: random, kept in localStorage (no personal data)
 * - session: where this visit came from (referrer + UTM), kept for the tab's session
 * - first touch: the very first source we saw for this browser, kept 90 days and sent with enquiries
 */

const VISITOR_KEY = "rk_vid";
const SESSION_KEY = "rk_session";
const FIRST_TOUCH_KEY = "rk_first_touch";
const FIRST_TOUCH_MAX_AGE_MS = 90 * 24 * 60 * 60 * 1000;

function randomId(prefix) {
  const raw =
    typeof crypto !== "undefined" && crypto.randomUUID
      ? crypto.randomUUID()
      : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;
  return `${prefix}-${raw}`.slice(0, 64);
}

function readJson(storage, key) {
  try {
    return JSON.parse(storage.getItem(key) || "null");
  } catch {
    return null;
  }
}

function writeJson(storage, key, value) {
  try {
    storage.setItem(key, JSON.stringify(value));
  } catch {
    /* storage full or blocked: tracking is best-effort */
  }
}

export function getVisitorId() {
  try {
    let id = localStorage.getItem(VISITOR_KEY);
    if (!id) {
      id = randomId("v");
      localStorage.setItem(VISITOR_KEY, id);
    }
    return id;
  } catch {
    return "";
  }
}

function readCampaign() {
  const params = new URLSearchParams(window.location.search);
  return {
    utmSource: params.get("utm_source") || "",
    utmMedium: params.get("utm_medium") || "",
    utmCampaign: params.get("utm_campaign") || "",
    gclid: params.get("gclid") || "",
    fbclid: params.get("fbclid") || "",
  };
}

/** A new campaign link or outside referral mid-session starts a new session (as GA does). */
function arrivedFromNewSource(session) {
  const campaign = readCampaign();
  const hasCampaign = Object.values(campaign).some(Boolean);
  if (hasCampaign && ["utmSource", "utmMedium", "utmCampaign", "gclid", "fbclid"].some((k) => campaign[k] !== (session[k] || ""))) {
    return true;
  }
  const referrer = document.referrer || "";
  return isExternalReferrer(referrer) && referrer !== session.referrer;
}

/** Where this browsing session started: kept for the tab session unless a new source arrives. */
export function getSession() {
  if (typeof window === "undefined") return null;
  let session = readJson(sessionStorage, SESSION_KEY);
  if (!session?.id || arrivedFromNewSource(session)) {
    session = {
      id: randomId("s"),
      referrer: document.referrer || "",
      landingPage: `${window.location.pathname}${window.location.search}`,
      startedAt: new Date().toISOString(),
      ...readCampaign(),
    };
    writeJson(sessionStorage, SESSION_KEY, session);
  }
  return session;
}

function isExternalReferrer(referrer) {
  if (!referrer) return false;
  try {
    return new URL(referrer).host !== window.location.host;
  } catch {
    return false;
  }
}

/** First source seen for this browser; a later campaign or outside referral does not overwrite it. */
function rememberFirstTouch(session) {
  const existing = readJson(localStorage, FIRST_TOUCH_KEY);
  const fresh = existing && Date.now() - new Date(existing.firstSeenAt).getTime() < FIRST_TOUCH_MAX_AGE_MS;
  if (fresh) return existing;
  const touch = {
    referrer: isExternalReferrer(session.referrer) ? session.referrer : "",
    landingPage: session.landingPage,
    utmSource: session.utmSource,
    utmMedium: session.utmMedium,
    utmCampaign: session.utmCampaign,
    gclid: session.gclid,
    fbclid: session.fbclid,
    firstSeenAt: new Date().toISOString(),
  };
  writeJson(localStorage, FIRST_TOUCH_KEY, touch);
  return touch;
}

/** Attribution sent with an enquiry. The server re-classifies the source itself. */
export function getLeadAttribution() {
  if (typeof window === "undefined") return undefined;
  try {
    const session = getSession();
    const firstTouch = rememberFirstTouch(session);
    return { ...firstTouch, visitorId: getVisitorId() };
  } catch {
    return undefined;
  }
}

function isAdminPath(path) {
  return path.startsWith("/admin");
}

/** Fire-and-forget; never throws, never delays the page. */
export function trackEvent(event = "pageview") {
  if (typeof window === "undefined") return;
  const page = `${window.location.pathname}${window.location.search}`;
  if (isAdminPath(window.location.pathname)) return;
  if (navigator.webdriver) return;
  try {
    const session = getSession();
    rememberFirstTouch(session);
    const body = JSON.stringify({
      event,
      page,
      title: document.title || "",
      visitorId: getVisitorId(),
      sessionId: session.id,
      session: {
        referrer: isExternalReferrer(session.referrer) ? session.referrer : "",
        landingPage: session.landingPage,
        utmSource: session.utmSource,
        utmMedium: session.utmMedium,
        utmCampaign: session.utmCampaign,
        gclid: session.gclid,
        fbclid: session.fbclid,
      },
      resolution: `${window.screen?.width || 0}x${window.screen?.height || 0}`,
      language: navigator.language || "",
    });
    const headers = { "Content-Type": "application/json" };
    const token = localStorage.getItem("token");
    if (token) headers.Authorization = `Bearer ${token}`;
    fetch(`${API.defaults.baseURL}/visits`, {
      method: "POST",
      headers,
      body,
      keepalive: true,
    }).catch(() => {});
  } catch {
    /* best-effort */
  }
}
