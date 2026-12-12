import axios from "axios";

const api = axios.create({ baseURL: "http://localhost:5000/api" });

const TOKEN_KEY = "taskflow_token";
const USER_KEY = "taskflow_user";

function notifyUnauthorized() {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new Event("taskflow:unauthorized"));
  }
}

export function clearStoredSession() {
  localStorage.removeItem(TOKEN_KEY);
  localStorage.removeItem(USER_KEY);
  notifyUnauthorized();
}

export function storeSession(token, user) {
  localStorage.setItem(TOKEN_KEY, token);
  localStorage.setItem(USER_KEY, JSON.stringify(user));
}

function decodeUserFromToken(token) {
  try {
    const payload = token.split(".")[1];
    const decoded = JSON.parse(atob(payload.replace(/-/g, "+").replace(/_/g, "/")));
    if (decoded.exp && decoded.exp * 1000 <= Date.now()) return null;
    return { id: decoded.id, name: "Authenticated user", role: decoded.role };
  } catch {
    return null;
  }
}

function isExpiredToken(token) {
  try {
    const payload = token.split(".")[1];
    if (!payload) return false;
    const decoded = JSON.parse(atob(payload.replace(/-/g, "+").replace(/_/g, "/")));
    return Boolean(decoded.exp && decoded.exp * 1000 <= Date.now());
  } catch {
    return false;
  }
}

function readStoredUser() {
  const saved = localStorage.getItem(USER_KEY);
  if (saved) {
    try {
      return JSON.parse(saved);
    } catch {
      localStorage.removeItem(USER_KEY);
    }
  }
  return null;
}

export async function restoreSession(validate = () => api.get("/dashboard")) {
  const token = localStorage.getItem(TOKEN_KEY);
  if (!token) {
    localStorage.removeItem(USER_KEY);
    return null;
  }

  if (isExpiredToken(token)) {
    clearStoredSession();
    return null;
  }

  const user = readStoredUser() || decodeUserFromToken(token);
  if (!user) {
    clearStoredSession();
    return null;
  }

  try {
    await validate();
    return user;
  } catch (error) {
    const message = String(error.message || "");
    const invalidSession = error.response?.status === 401
      || /unauthorized|invalid token|expired token/i.test(message);
    if (invalidSession) {
      clearStoredSession();
      return null;
    }
    return user;
  }
}

api.interceptors.request.use((config) => {
  const token = localStorage.getItem(TOKEN_KEY);
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

api.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error.response?.status === 401) clearStoredSession();
    return Promise.reject(error);
  }
);

export default api;
