export const getToken = () => {
  if (typeof window === "undefined") return null;
  return localStorage.getItem("token");
};

export const getUser = () => {
  if (typeof window === "undefined") return null;
  try {
    return JSON.parse(localStorage.getItem("user"));
  } catch {
    return null;
  }
};

/* True if the JWT is missing, unreadable, or past its exp (with a 60s margin). */
export const isTokenExpired = (token) => {
  if (!token) return true;
  try {
    const b64 = token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/");
    const { exp } = JSON.parse(atob(b64));
    return typeof exp === "number" && exp * 1000 < Date.now() + 60_000;
  } catch {
    return true;
  }
};

export const clearSession = () => {
  if (typeof window === "undefined") return;
  localStorage.removeItem("token");
  localStorage.removeItem("user");
  localStorage.removeItem("userName");
  localStorage.removeItem("role");
};

/* Admin "remember this device": lets this browser skip the emailed login code. It must
   survive logout, so code that wipes storage uses clearStorageKeepDevice(). */
export const ADMIN_DEVICE_KEY = "rk_admin_device";

export const getAdminDeviceToken = () => {
  if (typeof window === "undefined") return undefined;
  return localStorage.getItem(ADMIN_DEVICE_KEY) || undefined;
};

export const saveAdminDeviceToken = (token) => {
  if (typeof window !== "undefined" && token) localStorage.setItem(ADMIN_DEVICE_KEY, token);
};

export const forgetAdminDeviceToken = () => {
  if (typeof window !== "undefined") localStorage.removeItem(ADMIN_DEVICE_KEY);
};

/** localStorage.clear(), except the remembered-device token. */
export const clearStorageKeepDevice = () => {
  if (typeof window === "undefined") return;
  const device = localStorage.getItem(ADMIN_DEVICE_KEY);
  localStorage.clear();
  if (device) localStorage.setItem(ADMIN_DEVICE_KEY, device);
};

export const logout = () => {
  if (typeof window !== "undefined") {
    clearSession();
    window.location.href = "/login";
  }
};
