import { useEffect } from "react";
import { HiOutlineSparkles, HiOutlineXMark } from "react-icons/hi2";

/**
 * Displays a polite announcement popup when an administrator has disabled Membership Plans
 * so clients stay in the portal instead of being redirected away.
 */
export default function MembershipOpeningSoonModal({ isOpen, onClose }) {
  useEffect(() => {
    if (!isOpen) return undefined;
    const handleKeyDown = (e) => {
      if (e.key === "Escape") onClose?.();
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="membership-opening-soon-title"
      onClick={onClose}
      style={{
        position: "fixed",
        inset: 0,
        zIndex: 9999,
        background: "rgba(15, 23, 42, 0.72)",
        backdropFilter: "blur(6px)",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        padding: "16px",
      }}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        style={{
          width: "100%",
          maxWidth: "460px",
          background: "linear-gradient(145deg, #0f172a 0%, #1e293b 100%)",
          border: "1.5px solid rgba(251, 191, 36, 0.35)",
          borderRadius: "20px",
          padding: "28px 26px",
          color: "#f8fafc",
          boxShadow: "0 24px 60px rgba(0, 0, 0, 0.45)",
          position: "relative",
          textAlign: "center",
          fontFamily: "'Inter', sans-serif",
        }}
      >
        <button
          type="button"
          onClick={onClose}
          aria-label="Close"
          style={{
            position: "absolute",
            top: "14px",
            right: "14px",
            width: "32px",
            height: "32px",
            borderRadius: "999px",
            border: "1px solid rgba(255, 255, 255, 0.14)",
            background: "rgba(255, 255, 255, 0.08)",
            color: "#cbd5e1",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            cursor: "pointer",
          }}
        >
          <HiOutlineXMark size={18} />
        </button>

        <div
          style={{
            width: "56px",
            height: "56px",
            borderRadius: "16px",
            background: "rgba(245, 158, 11, 0.15)",
            border: "1px solid rgba(245, 158, 11, 0.4)",
            color: "#fbbf24",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            margin: "0 auto 14px auto",
          }}
        >
          <HiOutlineSparkles size={28} />
        </div>

        <span
          style={{
            display: "inline-block",
            padding: "4px 12px",
            borderRadius: "999px",
            background: "rgba(245, 158, 11, 0.16)",
            border: "1px solid rgba(245, 158, 11, 0.38)",
            color: "#fcd34d",
            fontSize: "11px",
            fontWeight: 800,
            letterSpacing: "0.7px",
            textTransform: "uppercase",
            marginBottom: "12px",
          }}
        >
          Coming Soon
        </span>

        <h3
          id="membership-opening-soon-title"
          style={{
            margin: "0 0 10px 0",
            fontSize: "20px",
            fontWeight: 800,
            color: "#ffffff",
          }}
        >
          Membership Plan Is Opening Soon!
        </h3>

        <p
          style={{
            margin: "0 0 22px 0",
            fontSize: "13.5px",
            lineHeight: 1.6,
            color: "#cbd5e1",
          }}
        >
          Membership plans are currently disabled while we prepare upcoming tiers and retainer benefits. Right now you already enjoy full, free access to Document Vault, Invoices &amp; Receipts, and Appointments.
        </p>

        <button
          type="button"
          onClick={onClose}
          style={{
            width: "100%",
            padding: "11px 20px",
            borderRadius: "10px",
            border: "none",
            background: "linear-gradient(135deg, #f59e0b 0%, #d97706 100%)",
            color: "#ffffff",
            fontSize: "14px",
            fontWeight: 700,
            cursor: "pointer",
            boxShadow: "0 8px 20px rgba(217, 119, 6, 0.35)",
          }}
        >
          Got It
        </button>
      </div>
    </div>
  );
}
