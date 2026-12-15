import { useState, useEffect } from "react";
import PortalTopBar from "../components/PortalTopBar";
import Footer from "../components/Footer";
import "../styles/AdminRoute.css";
import Sidebar from "../components/Sidebar";
import { Outlet } from "react-router-dom";
import api from "../api/axiosInstance";
import { getStaffSessionKey, notifyStaffLogout } from "../utils/tokenHelper";

export default function StaffRoutes() {
  const [sidebarOpen, setSidebarOpen] = useState(false);

  // Send real-time session heartbeat & notify logout if tab/browser is closed
  useEffect(() => {
    let active = true;
    const sendHeartbeat = async () => {
      if (!active) return;
      try {
        const res = await api.post("/Staff/Session/Heartbeat", {
          sessionKey: getStaffSessionKey() || "",
        });
        if (res.data?.sessionKey) {
          sessionStorage.setItem("skc-staff-session-key", res.data.sessionKey);
        }
      } catch (err) {
        void err;
      }
    };

    sendHeartbeat();
    const interval = setInterval(sendHeartbeat, 20000);

    const handlePageHide = () => {
      notifyStaffLogout("TAB_CLOSED");
    };
    window.addEventListener("pagehide", handlePageHide);
    window.addEventListener("beforeunload", handlePageHide);

    return () => {
      active = false;
      clearInterval(interval);
      window.removeEventListener("pagehide", handlePageHide);
      window.removeEventListener("beforeunload", handlePageHide);
    };
  }, []);

  return (
    <div className="admin-route-container">
      <PortalTopBar onToggleSidebar={() => setSidebarOpen(prev => !prev)} />
      <div className="admin-body-layout">
        <Sidebar isOpen={sidebarOpen} setIsOpen={setSidebarOpen} />
        <main className="admin-child-route">
          <Outlet />
          <Footer />
        </main>
      </div>
    </div>
  );
}
