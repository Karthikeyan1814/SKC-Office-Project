import { isTokenExpired, getAuthToken, getAuthRole } from "./tokenHelper";

/**
 * Handles "Book Consultation Slot" / "Schedule Office Visit / Call" clicks globally.
 * - Logged-in CLIENT -> redirects to /Client/Appointments
 * - Logged-in ADMIN  -> redirects to /Admin/Appointments
 * - Logged-in STAFF  -> redirects to /Staff/Appointments
 * - Non-logged-in visitor -> opens the public guest consultation scheduling modal
 */
export function handleConsultationNavigation(navigate) {
  const token = getAuthToken();
  const role = (getAuthRole() || "").toUpperCase();
  const isLoggedIn = Boolean(token && !isTokenExpired(token));

  if (isLoggedIn) {
    if (role === "CLIENT") {
      if (navigate) navigate("/Client/Appointments");
      else window.location.assign("/Client/Appointments");
      return;
    }
    if (role === "ADMIN") {
      if (navigate) navigate("/Admin/Appointments");
      else window.location.assign("/Admin/Appointments");
      return;
    }
    if (role === "STAFF") {
      if (navigate) navigate("/Staff/Appointments");
      else window.location.assign("/Staff/Appointments");
      return;
    }
  }

  window.dispatchEvent(new CustomEvent("open-public-booking"));
}
