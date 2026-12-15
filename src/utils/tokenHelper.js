import toast from "react-hot-toast";

/**
 * 60-Day Token Expiration & Auto-Logout Helper
 */

export function parseJwtPayload(token) {
  if (!token || typeof token !== "string") return null;
  try {
    const parts = token.split(".");
    if (parts.length !== 3) return null;
    const base64Url = parts[1];
    const base64 = base64Url.replace(/-/g, "+").replace(/_/g, "/");
    const jsonPayload = decodeURIComponent(
      atob(base64)
        .split("")
        .map((c) => "%" + ("00" + c.charCodeAt(0).toString(16)).slice(-2))
        .join("")
    );
    return JSON.parse(jsonPayload);
  } catch (err) {
    void err;
    return null;
  }
}

export function isTokenExpired(token) {
  const payload = parseJwtPayload(token);
  if (!payload || !payload.exp) {
    return true; // No expiration or invalid token -> treated as expired
  }
  // exp is in seconds; Date.now() is in milliseconds
  return Date.now() >= payload.exp * 1000;
}

export function getTokenRemainingDays(token) {
  const payload = parseJwtPayload(token);
  if (!payload || !payload.exp) return 0;
  const msRemaining = payload.exp * 1000 - Date.now();
  if (msRemaining <= 0) return 0;
  return Math.max(0, Math.floor(msRemaining / (1000 * 60 * 60 * 24)));
}

const AUTH_KEYS = [
  "skc-token",
  "skc-role",
  "skc-user",
  "skc-mobile",
  "skc-name",
  "skc-id",
  "skc-email",
  "skc-gstin",
  "skc-pan",
  "skc-address",
  "skc-temppass",
  "skc-deactivated",
  "skc-reconsultation-requested",
  "skc-token-saved-at",
  "skc-session-started",
  "skc-staff-session-key",
  "skc_billing_client",
];

export function getAuthToken() {
  if (typeof window === "undefined") return null;
  try {
    return window.sessionStorage.getItem("skc-token") || window.localStorage.getItem("skc-token");
  } catch {
    return null;
  }
}

export function getAuthRole() {
  if (typeof window === "undefined") return null;
  try {
    return window.sessionStorage.getItem("skc-role") || window.localStorage.getItem("skc-role");
  } catch {
    return null;
  }
}

export function getAuthUserName() {
  if (typeof window === "undefined") return "";
  try {
    return window.sessionStorage.getItem("skc-name") || window.localStorage.getItem("skc-name") || "";
  } catch {
    return "";
  }
}

export function getAuthUserId() {
  if (typeof window === "undefined") return "";
  try {
    return window.sessionStorage.getItem("skc-id") || window.localStorage.getItem("skc-id") || "";
  } catch {
    return "";
  }
}

export function getStaffSessionKey() {
  if (typeof window === "undefined") return null;
  try {
    return window.sessionStorage.getItem("skc-staff-session-key");
  } catch {
    return null;
  }
}

export function setAuthSession(data = {}) {
  if (typeof window === "undefined") return;
  const {
    token,
    role,
    name,
    id,
    mobile,
    email,
    gstin,
    pan,
    address,
    isTempPass,
    isDeactivated,
    reconsultationRequested,
    sessionKey,
  } = data;

  const isStaff = String(role || "").toUpperCase() === "STAFF";
  const target = isStaff ? window.sessionStorage : window.localStorage;
  const other = isStaff ? window.localStorage : window.sessionStorage;

  // Ensure Staff credentials live strictly in sessionStorage (and never in localStorage)
  AUTH_KEYS.forEach((key) => {
    try {
      other.removeItem(key);
    } catch (err) {
      void err;
    }
  });

  if (token) target.setItem("skc-token", token);
  if (role) target.setItem("skc-role", role);
  if (name !== undefined && name !== null) target.setItem("skc-name", name || "");
  if (id !== undefined && id !== null) target.setItem("skc-id", String(id));
  if (mobile) target.setItem("skc-mobile", mobile);
  if (email) target.setItem("skc-email", email);
  if (gstin) target.setItem("skc-gstin", gstin);
  if (pan) target.setItem("skc-pan", pan);
  if (address) target.setItem("skc-address", address);
  if (sessionKey) target.setItem("skc-staff-session-key", sessionKey);

  if (!isStaff) {
    target.setItem("skc-temppass", isTempPass ? "true" : "false");
    target.setItem("skc-deactivated", isDeactivated ? "true" : "false");
    target.setItem("skc-reconsultation-requested", reconsultationRequested ? "true" : "false");
  }
}

export async function notifyStaffLogout(reason = "MANUAL_LOGOUT") {
  if (typeof window === "undefined") return;
  try {
    const role = (getAuthRole() || "").toUpperCase();
    const token = window.sessionStorage.getItem("skc-token");
    if (role !== "STAFF" || !token) return;

    const sessionKey = getStaffSessionKey();
    const baseUrl = (import.meta.env.VITE_API_BASE_URL || "").trim().replace(/\/+$/, "");
    if (!baseUrl) return;

    await fetch(`${baseUrl}/Staff/Session/Logout`, {
      method: "POST",
      keepalive: true,
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ sessionKey: sessionKey || "", reason }),
    });
  } catch (err) {
    void err;
  }
}

export function clearUserSession(showToast = true, message = "Session expired (60-day limit). Please sign in again.") {
  AUTH_KEYS.forEach((key) => {
    try {
      localStorage.removeItem(key);
      sessionStorage.removeItem(key);
    } catch (err) {
      void err;
    }
  });

  if (showToast && message) {
    toast.error(message, { id: "session-expired", duration: 5000 });
  }

  // Dispatch global custom event for any listeners
  try {
    window.dispatchEvent(new Event("skc-auth-logout"));
  } catch (err) {
    void err;
  }
}

export function enforceTokenExpiryCheck() {
  const token = getAuthToken();
  if (!token) return false;

  if (isTokenExpired(token)) {
    console.warn("[Auth] 60-day token has expired. Triggering auto-logout.");
    clearUserSession(true, "Your 60-day session has expired. You have been automatically logged out.");
    const publicPaths = ["/SignIn", "/signin", "/", "/actDetails", "/actdetails", "/Unauthorized"];
    const isPublic = publicPaths.some((p) => window.location.pathname.toLowerCase() === p.toLowerCase());
    if (!isPublic) {
      window.location.href = "/SignIn";
    }
    return true;
  }
  return false;
}
