import axios from "axios";

const rawBaseUrl =
  process.env.NEXT_PUBLIC_API_URL ||
  "https://routerhub-backend.onrender.com/api";

const baseURL = rawBaseUrl.endsWith("/api")
  ? rawBaseUrl
  : `${rawBaseUrl.replace(/\/$/, "")}/api`;

const API = axios.create({
  baseURL,
  timeout: 15000,
});

API.interceptors.request.use(
  (config) => {
    if (typeof window !== "undefined") {
      const token = localStorage.getItem("token");
      config.headers = config.headers || {};
      if (token) {
        if (typeof config.headers.set === "function") {
          config.headers.set("Authorization", `Bearer ${token}`);
        } else {
          config.headers.Authorization = `Bearer ${token}`;
        }
      }
    }
    return config;
  },
  (error) => Promise.reject(error)
);

// Admin sessions last 12 hours. When one ends mid-task, go back to the admin login
// instead of leaving every admin request failing.
API.interceptors.response.use(
  (response) => response,
  (error) => {
    if (
      typeof window !== "undefined" &&
      error.response?.status === 401 &&
      window.location.pathname.startsWith("/admin") &&
      window.location.pathname !== "/admin/login"
    ) {
      ["token", "user", "userName", "role"].forEach((key) => localStorage.removeItem(key));
      window.location.assign("/admin/login?expired=1");
    } else if (
      typeof window !== "undefined" &&
      error.response?.status === 401 &&
      error.config?.headers?.Authorization
    ) {
      // This login was ended (password reset or account removed): forget it, so the page
      // asks the shopper to sign in instead of failing again and again
      ["token", "user", "userName", "role"].forEach((key) => localStorage.removeItem(key));
    }
    return Promise.reject(error);
  }
);

export default API;
