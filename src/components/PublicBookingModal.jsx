import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import api from "../api/axiosInstance";
import toast from "react-hot-toast";
import { HiOutlineXMark } from "react-icons/hi2";
import { isTokenExpired, getAuthToken, getAuthRole } from "../utils/tokenHelper";

const INITIAL_FORM = {
  clientName: "",
  clientEmail: "",
  clientMobile: "",
  appointmentType: "ONLINE",
  requestedDateTime: "",
  clientNote: "",
};

export default function PublicBookingModal() {
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [guestForm, setGuestForm] = useState(INITIAL_FORM);

  useEffect(() => {
    const handleOpenBooking = () => {
      const token = getAuthToken();
      const role = (getAuthRole() || "").toUpperCase();
      if (token && !isTokenExpired(token)) {
        if (role === "CLIENT") {
          navigate("/Client/Appointments");
          return;
        }
        if (role === "ADMIN") {
          navigate("/Admin/Appointments");
          return;
        }
        if (role === "STAFF") {
          navigate("/Staff/Appointments");
          return;
        }
      }
      setOpen(true);
    };

    window.addEventListener("open-public-booking", handleOpenBooking);
    if (window.location.hash === "#bookcall") {
      handleOpenBooking();
    }
    return () => window.removeEventListener("open-public-booking", handleOpenBooking);
  }, [navigate]);

  const handleGuestBooking = async (e) => {
    e.preventDefault();
    if (!guestForm.clientName || !guestForm.clientEmail || !guestForm.clientMobile || !guestForm.requestedDateTime) {
      toast.error("Please complete all required fields");
      return;
    }

    setSubmitting(true);
    try {
      let dt = guestForm.requestedDateTime;
      if (dt && dt.length === 16) {
        dt = `${dt}:00`;
      }
      const payload = {
        clientName: guestForm.clientName.trim(),
        clientEmail: guestForm.clientEmail.trim(),
        clientMobile: guestForm.clientMobile.trim(),
        appointmentType: guestForm.appointmentType,
        requestedDateTime: dt,
        clientNote: guestForm.clientNote,
      };

      await api.post("/Public/Appointment/Book", payload);
      toast.success("🎯 Consultation request submitted! Our office will confirm your slot shortly.");
      setOpen(false);
      setGuestForm(INITIAL_FORM);
    } catch (err) {
      const msg = err.response?.data?.message || err.message || "Failed to submit booking request";
      toast.error(msg);
    } finally {
      setSubmitting(false);
    }
  };

  if (!open) return null;

  return (
    <div
      style={{
        position: "fixed",
        inset: 0,
        background: "rgba(15, 23, 42, 0.75)",
        backdropFilter: "blur(8px)",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        zIndex: 999999,
        padding: "16px",
      }}
      onClick={() => !submitting && setOpen(false)}
    >
      <div
        style={{
          background: "#ffffff",
          borderRadius: "24px",
          padding: "28px 24px",
          width: "100%",
          maxWidth: "520px",
          boxShadow: "0 25px 60px rgba(0, 0, 0, 0.35)",
          position: "relative",
          fontFamily: "var(--font2, 'Nunito', sans-serif)",
          maxHeight: "90vh",
          overflowY: "auto",
        }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Modal Header */}
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: "12px", marginBottom: "20px" }}>
          <div>
            <div style={{ display: "inline-flex", alignItems: "center", gap: "6px", background: "#eef2ff", color: "#4338ca", padding: "4px 12px", borderRadius: "16px", fontSize: "11.5px", fontWeight: "800", textTransform: "uppercase", letterSpacing: "0.5px", marginBottom: "8px" }}>
              ✨ Public Appointment Desk
            </div>
            <h3 style={{ margin: 0, fontSize: "22px", fontWeight: "800", color: "#0f172a" }}>
              Book Consultation Slot
            </h3>
            <p style={{ margin: "4px 0 0 0", fontSize: "13px", color: "#64748b" }}>
              Direct consultation with Sri Kathiravan &amp; Co. specialists. No account required.
            </p>
          </div>
          <button
            type="button"
            disabled={submitting}
            onClick={() => setOpen(false)}
            style={{
              background: "#f1f5f9",
              border: "none",
              borderRadius: "10px",
              padding: "8px",
              cursor: submitting ? "not-allowed" : "pointer",
              color: "#64748b",
            }}
          >
            <HiOutlineXMark size={20} />
          </button>
        </div>

        {/* Modal Form */}
        <form onSubmit={handleGuestBooking} style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
          <div>
            <label style={{ display: "block", fontSize: "12px", fontWeight: "700", color: "#334155", marginBottom: "6px", textTransform: "uppercase" }}>
              Your Full Name *
            </label>
            <input
              type="text"
              required
              value={guestForm.clientName}
              onChange={(e) => setGuestForm({ ...guestForm, clientName: e.target.value })}
              placeholder="e.g. Keerthana Kumar / Velan Textiles"
              style={{
                width: "100%",
                padding: "11px 14px",
                borderRadius: "10px",
                border: "1.5px solid #cbd5e1",
                fontSize: "14px",
                background: "#f8fafc",
                boxSizing: "border-box",
                outline: "none",
              }}
            />
          </div>

          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(190px, 1fr))", gap: "12px" }}>
            <div>
              <label style={{ display: "block", fontSize: "12px", fontWeight: "700", color: "#334155", marginBottom: "6px", textTransform: "uppercase" }}>
                Mobile Number *
              </label>
              <input
                type="tel"
                required
                value={guestForm.clientMobile}
                onChange={(e) => setGuestForm({ ...guestForm, clientMobile: e.target.value })}
                placeholder="e.g. 9876543210"
                style={{
                  width: "100%",
                  padding: "11px 14px",
                  borderRadius: "10px",
                  border: "1.5px solid #cbd5e1",
                  fontSize: "14px",
                  background: "#f8fafc",
                  boxSizing: "border-box",
                  outline: "none",
                }}
              />
            </div>

            <div>
              <label style={{ display: "block", fontSize: "12px", fontWeight: "700", color: "#334155", marginBottom: "6px", textTransform: "uppercase" }}>
                Email Address *
              </label>
              <input
                type="email"
                required
                value={guestForm.clientEmail}
                onChange={(e) => setGuestForm({ ...guestForm, clientEmail: e.target.value })}
                placeholder="yourname@gmail.com"
                style={{
                  width: "100%",
                  padding: "11px 14px",
                  borderRadius: "10px",
                  border: "1.5px solid #cbd5e1",
                  fontSize: "14px",
                  background: "#f8fafc",
                  boxSizing: "border-box",
                  outline: "none",
                }}
              />
            </div>
          </div>

          <div>
            <label style={{ display: "block", fontSize: "12px", fontWeight: "700", color: "#334155", marginBottom: "6px", textTransform: "uppercase" }}>
              Session Format *
            </label>
            <select
              value={guestForm.appointmentType}
              onChange={(e) => setGuestForm({ ...guestForm, appointmentType: e.target.value })}
              style={{
                width: "100%",
                padding: "11px 14px",
                borderRadius: "10px",
                border: "1.5px solid #cbd5e1",
                fontSize: "14px",
                background: "#f8fafc",
                boxSizing: "border-box",
                outline: "none",
              }}
            >
              <option value="ONLINE">Online Meeting (Google Meet / Screen Share)</option>
              <option value="IN_PERSON">In-Person at SKC Corporate Office</option>
              <option value="PHONE">Direct Tele-Consultation</option>
            </select>
          </div>

          <div>
            <label style={{ display: "block", fontSize: "12px", fontWeight: "700", color: "#334155", marginBottom: "6px", textTransform: "uppercase" }}>
              Preferred Date &amp; Time *
            </label>
            <input
              type="datetime-local"
              required
              value={guestForm.requestedDateTime}
              onChange={(e) => setGuestForm({ ...guestForm, requestedDateTime: e.target.value })}
              style={{
                width: "100%",
                padding: "11px 14px",
                borderRadius: "10px",
                border: "1.5px solid #cbd5e1",
                fontSize: "14px",
                background: "#f8fafc",
                boxSizing: "border-box",
                outline: "none",
              }}
            />
          </div>

          <div>
            <label style={{ display: "block", fontSize: "12px", fontWeight: "700", color: "#334155", marginBottom: "6px", textTransform: "uppercase" }}>
              Consultation Topic / Notice Query
            </label>
            <textarea
              rows={3}
              value={guestForm.clientNote}
              onChange={(e) => setGuestForm({ ...guestForm, clientNote: e.target.value })}
              placeholder="Briefly describe your requirement: SCN reply, appeal, registration, returns..."
              style={{
                width: "100%",
                padding: "11px 14px",
                borderRadius: "10px",
                border: "1.5px solid #cbd5e1",
                fontSize: "14px",
                background: "#f8fafc",
                boxSizing: "border-box",
                outline: "none",
              }}
            />
          </div>

          <div style={{ display: "flex", justifyContent: "flex-end", gap: "12px", marginTop: "8px", flexWrap: "wrap" }}>
            <button
              type="button"
              disabled={submitting}
              onClick={() => setOpen(false)}
              style={{
                padding: "10px 18px",
                background: "#f1f5f9",
                color: "#475569",
                border: "none",
                borderRadius: "10px",
                fontWeight: "700",
                fontSize: "13px",
                cursor: submitting ? "not-allowed" : "pointer",
              }}
            >
              Cancel
            </button>

            <button
              type="submit"
              disabled={submitting}
              style={{
                padding: "11px 24px",
                background: "linear-gradient(135deg, #1e1b4b 0%, #4338ca 100%)",
                color: "#ffffff",
                border: "none",
                borderRadius: "10px",
                fontWeight: "800",
                fontSize: "13.5px",
                cursor: submitting ? "not-allowed" : "pointer",
                boxShadow: "0 4px 14px rgba(67, 56, 202, 0.3)",
              }}
            >
              {submitting ? "Submitting..." : "Submit Consultation Request"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
