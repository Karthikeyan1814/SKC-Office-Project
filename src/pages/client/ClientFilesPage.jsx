import { useState, useEffect, useRef, useMemo } from "react";
import { useNavigate } from "react-router-dom";
import api from "../../api/axiosInstance";
import toast from "react-hot-toast";
import "../../styles/ClientPortal.css";
import "../../styles/FileManagementHub.css";
import FileUploadProgress from "../../components/FileUploadProgress";
import MembershipOpeningSoonModal from "../../components/MembershipOpeningSoonModal";
import { triggerBrowserDownload, extractFileNameFromHeaders } from "../../utils/fileDownloader";
import { shareViaWhatsApp, shareViaEmail } from "../../utils/whatsappShareHelper";
import { FaWhatsapp, FaEnvelope, FaShareAlt } from "react-icons/fa";
import {
  HiOutlineFolderOpen,
  HiOutlineEye,
  HiOutlineArrowDownTray,
  HiOutlineArrowUpTray,
  HiOutlinePencilSquare,
  HiOutlineTrash,
  HiOutlineXMark,
  HiOutlineClock,
  HiOutlineDocumentText,
  HiOutlineExclamationTriangle,
  HiOutlineArrowPath,
  HiOutlineCalendarDays,
  HiOutlineSparkles,
  HiOutlineLockClosed,
  HiOutlineMagnifyingGlass,
  HiOutlinePhoto,
  HiOutlineTableCells,
  HiOutlineCodeBracketSquare,
} from "react-icons/hi2";

const CATEGORIES = [
  { key: "ALL", label: "All Documents", icon: "/all_files.svg" },
  { key: "GST", label: "Gst Documents", icon: "/gst.svg" },
  { key: "ROC", label: "Roc Documents", icon: "/roc.svg" },
  { key: "TAX", label: "Tax Documents", icon: "/tax.svg" },
  { key: "FINANCIAL", label: "Financial Statements", icon: "/finance.svg" },
  { key: "PAYROLL", label: "Pay Rolls", icon: "/payroll.svg" },
  { key: "CERTIFICATE", label: "Certificates", icon: "/certificate.svg" },
  { key: "COMPLIANCE", label: "Compliance Notice", icon: "/complaint.svg" },
  { key: "IMPORTANT", label: "Important File", icon: "/important.svg" },
  { key: "OTHER", label: "Other Documents", icon: "/other.svg" },
];

export default function ClientFilesPage() {
  const navigate = useNavigate();
  const [files, setFiles] = useState([]);
  const [loading, setLoading] = useState(true);
  const [isMember, setIsMember] = useState(false);
  const [membershipData, setMembershipData] = useState(null);
  const [membershipEnabled, setMembershipEnabled] = useState(false);
  const [showOpeningSoonModal, setShowOpeningSoonModal] = useState(false);

  // Folders & Hub Filter state
  const [folders, setFolders] = useState([]);
  const [selectedFolderId, setSelectedFolderId] = useState("ALL");
  const [activeCategory, setActiveCategory] = useState("ALL");
  const [searchQuery, setSearchQuery] = useState("");
  const [isSearchFocused, setIsSearchFocused] = useState(false);
  const [showAllCategoriesMobile, setShowAllCategoriesMobile] = useState(false);
  const [showAllFoldersMobile, setShowAllFoldersMobile] = useState(false);
  const [uploadFolderId, setUploadFolderId] = useState("");
  const [uploadFolderName, setUploadFolderName] = useState("");

  const displayedFolders = useMemo(() => {
    if (activeCategory === "ALL") return folders;
    return folders.filter((f) => f.category && f.category.toUpperCase() === activeCategory.toUpperCase());
  }, [folders, activeCategory]);

  // Upload modal state
  const [showUpload, setShowUpload] = useState(false);
  const [uploadFile, setUploadFile] = useState(null);
  const [customUploadFileName, setCustomUploadFileName] = useState("");

  // Inline Document Viewer State for Client
  const [viewingFile, setViewingFile] = useState(null);

  // Document Sharing State for Client (WhatsApp & Personal Email)
  const [showShareModal, setShowShareModal] = useState(false);
  const [sharingFile, setSharingFile] = useState(null);
  const [category, setCategory] = useState("COMPLIANCE");
  const [uploading, setUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [uploadBytes, setUploadBytes] = useState({ loaded: 0, total: 0 });
  const [uploadPhase, setUploadPhase] = useState("IDLE"); // 'IDLE' | 'UPLOADING' | 'PROCESSING' | 'SUCCESS' | 'ERROR'
  const [uploadErrorMsg, setUploadErrorMsg] = useState("");
  const uploadAbortRef = useRef(null);

  const fetchFolders = async () => {
    try {
      const res = await api.get("/Client/Folders");
      setFolders(res.data || []);
    } catch {}
  };

  const fetchFiles = async () => {
    setLoading(true);
    try {
      const res = await api.get("/Client/Files");
      setFiles(res.data || []);
    } catch {
      toast.error("Failed to load your files");
    } finally {
      setLoading(false);
    }
  };

  const checkMembership = async () => {
    try {
      const [statusRes, settingsRes] = await Promise.allSettled([
        api.get("/Client/Membership/Status"),
        api.get("/Public/Membership/GlobalSettings"),
      ]);
      if (statusRes.status === "fulfilled") {
        setMembershipData(statusRes.value.data);
        setIsMember(Boolean(statusRes.value.data?.isActive && statusRes.value.data?.membershipStatus === "MEMBER"));
      }
      if (settingsRes.status === "fulfilled") {
        setMembershipEnabled(Boolean(settingsRes.value.data?.membershipEnabled));
      }
    } catch {}
  };

  useEffect(() => {
    fetchFiles();
    fetchFolders();
    checkMembership();
  }, []);

  const planType = (membershipData?.membershipPlan || "").toUpperCase();

  // Inline File Viewer for Client
  const handleClientViewFile = async (f) => {
    const todayStr = new Date().toLocaleDateString("en-CA");
    const hasPassedDate = typeof f.expired === "boolean" ? f.expired : Boolean(f.expirationDate && f.expirationDate < todayStr);
    if (hasPassedDate && !isMember) {
      toast.error("This document has expired. Please click 'Request Extension' to renew access.");
      return;
    }
    try {
      toast.loading(`Loading ${f.fileName} for preview...`, { id: "client-view" });
      const res = await api.get(`/Client/Files/${f.id}/View`, { responseType: "blob" });
      const blobUrl = URL.createObjectURL(res.data);
      toast.dismiss("client-view");
      setViewingFile({ ...f, url: blobUrl });
    } catch (err) {
      toast.dismiss("client-view");
      if (err?.response?.status === 410) {
        toast.error("This document has expired. Please request an extension.");
      } else {
        toast.error("Failed to load document preview");
      }
    }
  };

  // Client Document Sharing Handlers
  const openShareModal = (f) => {
    const todayStr = new Date().toLocaleDateString("en-CA");
    const hasPassedDate = typeof f.expired === "boolean" ? f.expired : Boolean(f.expirationDate && f.expirationDate < todayStr);
    if (hasPassedDate && !isMember) {
      toast.error("This document has expired. Please request an extension before sharing.");
      return;
    }
    setSharingFile(f);
    setShowShareModal(true);
  };

  const handleWhatsAppShare = async (f) => {
    if (!f) return;
    try {
      toast.loading(`Preparing ${f.fileName} for WhatsApp...`, { id: "client-wa-share" });
      const res = await api.get(`/Client/Files/${f.id}/Download`, {
        responseType: "blob",
      });
      const fileBlob = res.data;
      const contentType = res.headers["content-type"] || f.fileType || fileBlob.type || "application/octet-stream";
      const resolvedName = extractFileNameFromHeaders(res.headers, f.fileName);
      toast.dismiss("client-wa-share");

      await shareViaWhatsApp({
        fileBlob,
        fileName: resolvedName,
        fileMimeType: contentType,
        phone: localStorage.getItem("skc-mobile") || "",
        title: resolvedName,
      });
    } catch (e) {
      toast.dismiss("client-wa-share");
      toast.error("Failed to prepare file for WhatsApp");
    }
  };

  const handleEmailShare = async (f) => {
    if (!f) return;
    try {
      toast.loading(`Preparing ${f.fileName} for Email...`, { id: "client-email-share" });
      const res = await api.get(`/Client/Files/${f.id}/Download`, {
        responseType: "blob",
      });
      const fileBlob = res.data;
      const contentType = res.headers["content-type"] || f.fileType || fileBlob.type || "application/octet-stream";
      const resolvedName = extractFileNameFromHeaders(res.headers, f.fileName);
      toast.dismiss("client-email-share");

      await shareViaEmail({
        fileBlob,
        fileName: resolvedName,
        fileMimeType: contentType,
        email: "",
        title: resolvedName,
      });
    } catch (e) {
      toast.dismiss("client-email-share");
      toast.error("Failed to prepare file for Email");
    }
  };

  const handleGmailWebShare = (f) => {
    if (!f) return;
    handleDownload(f.id, f.fileName);
    const subject = encodeURIComponent(`Document: ${f.fileName}`);
    const gmailUrl = `https://mail.google.com/mail/?view=cm&fs=1&su=${subject}`;
    window.open(gmailUrl, "_blank");
    toast.success("Document downloaded! Click 📎 in Gmail to attach.", { duration: 5000 });
  };

  const handleDownload = async (fileId, fileName) => {
    try {
      const res = await api.get(`/Client/Files/${fileId}/Download`, {
        responseType: "blob",
      });
      const resolvedName = extractFileNameFromHeaders(res.headers, fileName);
      const contentType = res.headers["content-type"] || res.data?.type;
      triggerBrowserDownload(res.data, resolvedName, contentType);
      toast.success(`Downloading ${resolvedName}...`);
    } catch (err) {
      if (err.response?.status === 410) {
        toast.error("This document has expired. Please request an extension.");
      } else {
        toast.error("Download failed");
      }
    }
  };

  const handleRequestExtension = async (fileId) => {
    try {
      const res = await api.post(`/Client/Files/${fileId}/RequestExtension`);
      toast.success(res.data.message || "Extension request submitted!");
      fetchFiles();
    } catch {
      toast.error("Failed to submit extension request");
    }
  };

  const handleClientUpload = async (e) => {
    e.preventDefault();
    if (!uploadFile) {
      toast.error("Please select a file to upload");
      return;
    }

    setUploading(true);
    setUploadProgress(0);
    setUploadBytes({ loaded: 0, total: uploadFile.size || 0 });
    setUploadPhase("UPLOADING");
    setUploadErrorMsg("");

    const abortController = new AbortController();
    uploadAbortRef.current = abortController;

    try {
      const formData = new FormData();
      formData.append("file", uploadFile);
      formData.append("category", category);
      if (customUploadFileName.trim()) {
        formData.append("customFileName", customUploadFileName.trim());
      }

      if (uploadFolderId) {
        formData.append("folderId", uploadFolderId);
      }
      if (uploadFolderName) {
        formData.append("folderName", uploadFolderName);
      }

      const res = await api.post("/Client/Files/Upload", formData, {
        timeout: 0, // Disable timeout to support large file uploads without premature abort
        signal: abortController.signal,
        onUploadProgress: (progressEvent) => {
          if (progressEvent.total) {
            const percent = Math.min(99, Math.round((progressEvent.loaded * 100) / progressEvent.total));
            setUploadProgress(percent);
            setUploadBytes({ loaded: progressEvent.loaded, total: progressEvent.total });
            if (progressEvent.loaded >= progressEvent.total) {
              setUploadProgress(100);
              setUploadPhase("PROCESSING");
            }
          }
        },
      });

      if (res.data?.status === "success") {
        setUploadPhase("SUCCESS");
        setUploadProgress(100);
        toast.success("File uploaded to your portal and admins notified!");
        setTimeout(() => {
          setShowUpload(false);
          setUploadFile(null);
          setCustomUploadFileName("");
          setUploadFolderId("");
          setUploadFolderName("");
          setUploadPhase("IDLE");
          setUploadProgress(0);
          fetchFiles();
        }, 800);
      } else {
        setUploadPhase("ERROR");
        const errMsg = res.data?.message || "File upload failed";
        setUploadErrorMsg(errMsg);
        toast.error(errMsg);
      }
    } catch (err) {
      if (err.name === "CanceledError" || err.code === "ERR_CANCELED") {
        toast.info("Upload cancelled");
        setUploadPhase("IDLE");
        setUploadProgress(0);
      } else {
        console.error(err);
        setUploadPhase("ERROR");
        const msg = err.response?.data?.message || err.message || "File upload failed";
        setUploadErrorMsg(msg);
        toast.error(msg);
      }
    } finally {
      setUploading(false);
    }
  };

  const handleCancelClientUpload = () => {
    if (uploadAbortRef.current) {
      uploadAbortRef.current.abort();
    }
  };

  // Rename file state & handler
  const [renamingFile, setRenamingFile] = useState(null);
  const [newFileName, setNewFileName] = useState("");
  const [renaming, setRenaming] = useState(false);

  const openRenameModal = (file) => {
    setRenamingFile(file);
    setNewFileName(file.fileName || "");
  };

  const handleRenameSubmit = async (e) => {
    e.preventDefault();
    if (!newFileName.trim()) {
      toast.error("File name cannot be empty");
      return;
    }
    setRenaming(true);
    try {
      await api.put(`/Client/Files/${renamingFile.id}/Rename`, {
        newFileName: newFileName.trim(),
      });
      toast.success("File renamed successfully!");
      setRenamingFile(null);
      fetchFiles();
    } catch (err) {
      toast.error(err.response?.data?.message || "Failed to rename file");
    } finally {
      setRenaming(false);
    }
  };

  // Delete file handler
  const handleDelete = async (fileId) => {
    if (!window.confirm("Are you sure you want to delete this file from your vault?")) return;
    try {
      await api.delete(`/Client/Files/${fileId}`);
      toast.success("File deleted successfully");
      fetchFiles();
    } catch {
      toast.error("Failed to delete file");
    }
  };

  // Helper: Format date with time
  const formatDateTime = (dateStr) => {
    if (!dateStr) return "N/A";
    try {
      const d = new Date(dateStr);
      if (isNaN(d.getTime())) return dateStr;
      return d.toLocaleDateString("en-IN", {
        day: "2-digit",
        month: "short",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
        hour12: true,
      });
    } catch {
      return dateStr;
    }
  };

  const getFileVisualInfo = (fileName = "") => {
    const ext = fileName.split(".").pop()?.toLowerCase() || "";
    if (ext === "pdf") {
      return { bg: "#fef2f2", color: "#dc2626", border: "#fecaca", icon: <HiOutlineDocumentText size={21} /> };
    }
    if (["jpg", "jpeg", "png", "gif", "webp", "svg"].includes(ext)) {
      return { bg: "#eff6ff", color: "#2563eb", border: "#bfdbfe", icon: <HiOutlinePhoto size={21} /> };
    }
    if (["xls", "xlsx", "csv"].includes(ext)) {
      return { bg: "#ecfdf5", color: "#059669", border: "#a7f3d0", icon: <HiOutlineTableCells size={21} /> };
    }
    if (["ipynb", "json", "py", "js", "ts", "html", "xml"].includes(ext)) {
      return { bg: "#f5f3ff", color: "#7c3aed", border: "#ddd6fe", icon: <HiOutlineCodeBracketSquare size={21} /> };
    }
    return { bg: "#fffbeb", color: "#d97706", border: "#fde68a", icon: <HiOutlineDocumentText size={21} /> };
  };

  const filteredFiles = files.filter((f) => {
    const matchesCategory =
      activeCategory === "ALL" ||
      (f.category && f.category.toUpperCase() === activeCategory.toUpperCase());

    if (!matchesCategory) return false;

    if (selectedFolderId !== "ALL") {
      const targetFolder = folders.find((fld) => String(fld.id) === String(selectedFolderId));
      const matchId = f.folderId && String(f.folderId) === String(selectedFolderId);
      const matchName =
        targetFolder &&
        f.folderName &&
        f.folderName.trim().toLowerCase() === (targetFolder.folderName || "").trim().toLowerCase();
      if (!matchId && !matchName && f.folderName !== selectedFolderId) {
        return false;
      }
    }

    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      const hit =
        (f.fileName || "").toLowerCase().includes(q) ||
        (f.category || "").toLowerCase().includes(q) ||
        (f.folderName || "").toLowerCase().includes(q) ||
        (f.userName || "").toLowerCase().includes(q);
      if (!hit) return false;
    }

    return true;
  });

  return (
    <div className="fmh-page">
      {/* Header with Title and Actions */}
      <div className="fmh-header">
        <div className="fmh-header-title-wrap">
          <h2 className="fmh-header-title">
            <HiOutlineFolderOpen size={28} color="#2563eb" /> My Documents &amp; Vault
          </h2>
          <p className="fmh-header-subtitle">
            Access, track, and download all audit and tax documents securely stored in AWS S3.
          </p>
        </div>

        <div className="fmh-header-actions">
          <button
            className="fmh-header-btn"
            onClick={fetchFiles}
            disabled={loading}
            style={{
              padding: "10px 16px",
              background: "#fff",
              color: "#374151",
              border: "1px solid #d1d5db",
              borderRadius: "10px",
              display: "flex",
              alignItems: "center",
              gap: "8px",
              cursor: loading ? "not-allowed" : "pointer",
              fontWeight: "600",
              fontSize: "13.5px",
              boxShadow: "0 2px 6px rgba(0,0,0,0.04)",
              transition: "all 0.2s",
            }}
            title="Refresh documents list"
          >
            <HiOutlineArrowPath size={17} style={{ animation: loading ? "spin 1s linear infinite" : "none" }} />
            {loading ? "Refreshing..." : "Refresh"}
          </button>

          <button
            className="fmh-header-btn"
            onClick={() => setShowUpload(true)}
            style={{
              padding: "10px 18px",
              background: "linear-gradient(135deg, #2563eb, #1d4ed8)",
              color: "#fff",
              border: "none",
              borderRadius: "10px",
              display: "flex",
              alignItems: "center",
              gap: "8px",
              cursor: "pointer",
              fontWeight: "600",
              fontSize: "13.5px",
              boxShadow: "0 4px 14px rgba(37,99,235,0.3)",
            }}
          >
            <HiOutlineArrowUpTray size={17} /> Upload Document
          </button>
        </div>
      </div>

      {/* ── TIER STATUS OR FREE REPOSITORY BANNER ────────────── */}
      {isMember ? (
        <div style={{
          background: planType === "PLATINUM" ? "linear-gradient(135deg, #2e1065, #4c1d95)" : "linear-gradient(135deg, #451a03, #78350f)",
          borderRadius: "14px",
          padding: "13px 16px",
          color: "#ffffff",
          marginBottom: "18px",
          border: `1.5px solid ${planType === "PLATINUM" ? "#a855f7" : "#f59e0b"}`,
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          flexWrap: "wrap",
          gap: "10px"
        }}>
          <div style={{ display: "flex", alignItems: "center", gap: "10px", minWidth: 0 }}>
            <span style={{ fontSize: "20px", flexShrink: 0 }}>
              {planType === "PLATINUM" ? "💎" : "🌟"}
            </span>
            <div style={{ minWidth: 0 }}>
              <strong style={{ fontSize: "13.5px", display: "block" }}>
                {planType === "PLATINUM" ? "Platinum Elite Vault: Permanent Storage & VIP File Desk Active" : "Gold VIP Vault: Priority Review & Document Advisory Desk"}
              </strong>
              <span style={{ fontSize: "12px", opacity: 0.85, display: "block" }}>
                {planType === "PLATINUM" ? "Unlimited cloud retention, custom file tags, and high-speed multi-file download." : "Audit filings, GST records, and notice advisory documents reviewed with priority."}
              </span>
            </div>
          </div>
        </div>
      ) : (
        <div style={{
          background: "linear-gradient(135deg, #f8fafc 0%, #f1f5f9 100%)",
          borderRadius: "14px",
          padding: "12px 16px",
          color: "#334155",
          marginBottom: "18px",
          border: "1px solid #e2e8f0",
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          flexWrap: "wrap",
          gap: "10px"
        }}>
          <div style={{ display: "flex", alignItems: "center", gap: "10px", minWidth: 0, flex: "1 1 240px" }}>
            <span style={{ fontSize: "18px", flexShrink: 0 }}>📁</span>
            <div style={{ minWidth: 0 }}>
              <strong style={{ fontSize: "13px", display: "block", color: "#0f172a" }}>
                Document Vault (Free for All Clients)
              </strong>
              <span style={{ fontSize: "12px", color: "#64748b", display: "block" }}>
                View, download, and transmit your accounting records, GST bills, and tax returns with zero charge.
              </span>
            </div>
          </div>
          <button
            type="button"
            onClick={() => (membershipEnabled ? navigate("/Client/Membership") : setShowOpeningSoonModal(true))}
            style={{
              padding: "7px 14px",
              background: "#ffffff",
              border: "1px solid #cbd5e1",
              borderRadius: "8px",
              color: "#475569",
              fontSize: "12px",
              fontWeight: "700",
              cursor: "pointer",
              display: "inline-flex",
              alignItems: "center",
              gap: "6px",
              whiteSpace: "nowrap"
            }}
          >
            <HiOutlineSparkles size={14} color="#d97706" /> View VIP Plans
          </button>
        </div>
      )}

      {/* Universal Sticky Search Bar with Glow Effect */}
      <div
        className={`sticky-search-wrapper ${isSearchFocused ? "is-focused" : ""} ${searchQuery ? "is-searching" : ""}`}
      >
        <HiOutlineMagnifyingGlass
          size={20}
          color={isSearchFocused ? "#2563eb" : (searchQuery ? "#3b82f6" : "#9ca3af")}
          style={{ transition: "color 0.2s ease", flexShrink: 0 }}
        />
        <input
          className="sticky-search-input"
          type="text"
          placeholder="Search by document name, category, or folder..."
          value={searchQuery}
          onFocus={() => setIsSearchFocused(true)}
          onBlur={() => setIsSearchFocused(false)}
          onChange={(e) => setSearchQuery(e.target.value)}
        />
        {searchQuery && (
          <button
            onClick={() => setSearchQuery("")}
            style={{ background: "none", border: "none", cursor: "pointer", color: "#9ca3af", display: "flex", padding: "4px", flexShrink: 0 }}
            title="Clear search query"
          >
            <HiOutlineXMark size={19} />
          </button>
        )}
      </div>

      {/* Categories Cards Section */}
      <div className="fmh-section">
        <div className="fmh-section-header">
          <h3 style={{ margin: 0, fontSize: "16px", fontWeight: "700", color: "#1e293b", display: "flex", alignItems: "center", gap: "8px" }}>
            Categories
            <span style={{ fontSize: "12px", background: "#f1f5f9", color: "#64748b", padding: "2px 8px", borderRadius: "999px", fontWeight: "600" }}>
              {CATEGORIES.length}
            </span>
          </h3>
          <button
            type="button"
            className={`fmh-mobile-toggle-btn ${showAllCategoriesMobile ? "is-active" : ""}`}
            onClick={() => setShowAllCategoriesMobile((prev) => !prev)}
          >
            {showAllCategoriesMobile ? "Compact Strip" : "View All"}
          </button>
        </div>

        <div className={`fmh-categories-grid ${showAllCategoriesMobile ? "is-expanded" : ""}`}>
          {CATEGORIES.map((cat) => {
            const isActive = activeCategory === cat.key;
            return (
              <div
                key={cat.key}
                className={`fmh-category-card ${isActive ? "is-active" : ""}`}
                onClick={() => {
                  setActiveCategory(cat.key);
                  setSelectedFolderId("ALL");
                  setShowAllCategoriesMobile(false);
                }}
                style={{
                  boxShadow: isActive ? "0 6px 18px rgba(37, 99, 235, 0.16)" : undefined,
                  border: isActive ? "1.5px solid #2563eb" : undefined,
                  borderBottom: isActive ? "3px solid #2563eb" : undefined,
                }}
              >
                <div className="fmh-category-icon-box" style={{ background: isActive ? "#eff6ff" : "#f8fafc" }}>
                  <img
                    className="fmh-category-icon"
                    src={cat.icon}
                    alt={cat.label}
                    onError={(e) => { e.currentTarget.style.display = "none"; }}
                  />
                </div>
                <h4 className="fmh-category-label" style={{ color: isActive ? "#1d4ed8" : "#374151" }}>
                  {cat.label}
                </h4>
              </div>
            );
          })}
        </div>
      </div>

      {/* ─── FOLDER-BASED STRUCTURE VIEW FOR CLIENT (Matching Admin Layout) ─── */}
      <div className="fmh-section">
        <div className="fmh-section-header">
          <div>
            <h3 style={{ margin: "0 0 3px 0", fontSize: "16px", fontWeight: "700", color: "#0f172a", display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
              <HiOutlineFolderOpen size={20} color="#2563eb" />
              Document Folders &amp; Vaults
              <span style={{ fontSize: "12px", background: "#eff6ff", color: "#1d4ed8", padding: "2px 8px", borderRadius: "999px", fontWeight: "700" }}>
                {displayedFolders.length} {displayedFolders.length === 1 ? "Folder" : "Folders"}
              </span>
            </h3>
            <p className="fmh-folders-subtitle" style={{ margin: 0, fontSize: "12.5px", color: "#64748b" }}>
              Browse your organized documents by folder under <strong>{CATEGORIES.find((c) => c.key === activeCategory)?.label || "Selected Category"}</strong>.
            </p>
          </div>

          <button
            type="button"
            className={`fmh-mobile-toggle-btn ${showAllFoldersMobile ? "is-active" : ""}`}
            onClick={() => setShowAllFoldersMobile((prev) => !prev)}
          >
            {showAllFoldersMobile ? "Swipe Strip" : "Grid View"}
          </button>
        </div>

        <div className={`fmh-folders-grid ${showAllFoldersMobile ? "is-expanded" : ""}`}>
          {/* All Files / All Folders Card */}
          {(() => {
            const isAllActive = selectedFolderId === "ALL";
            return (
              <div
                className="fmh-folder-card"
                onClick={() => {
                  setSelectedFolderId("ALL");
                  setShowAllFoldersMobile(false);
                }}
                style={{
                  boxShadow: isAllActive
                    ? "0 6px 20px rgba(37, 99, 235, 0.16)"
                    : undefined,
                  border: isAllActive ? "1.5px solid #2563eb" : undefined,
                  borderBottom: isAllActive ? "3px solid #2563eb" : undefined,
                }}
              >
                <div
                  className="fmh-folder-icon-wrap"
                  style={{
                    background: isAllActive ? "linear-gradient(135deg, #dbeafe, #bfdbfe)" : "#f1f5f9",
                    color: isAllActive ? "#1d4ed8" : "#475569",
                  }}
                >
                  <HiOutlineFolderOpen size={22} />
                </div>
                <div className="fmh-folder-info">
                  <h4
                    className="fmh-folder-name"
                    style={{
                      fontWeight: isAllActive ? "700" : "600",
                      color: isAllActive ? "#1d4ed8" : "#1e293b",
                    }}
                  >
                    All Vault Files ({files.length})
                  </h4>
                  <div className="fmh-folder-badges">
                    <span style={{ fontSize: "10.5px", color: isAllActive ? "#1e40af" : "#64748b", background: isAllActive ? "#eff6ff" : "#f1f5f9", padding: "2px 8px", borderRadius: "999px", fontWeight: "600" }}>
                      All Folders
                    </span>
                  </div>
                </div>
              </div>
            );
          })()}

          {/* Individual Folder Cards with Description Below Folder Name */}
          {displayedFolders.map((folder) => {
            const isSelected = String(selectedFolderId) === String(folder.id);
            const folderColor = folder.folderColor || "#2563eb";
            const folderFileCount = files.filter(
              (f) =>
                (f.folderId && String(f.folderId) === String(folder.id)) ||
                (f.folderName && folder.folderName && f.folderName.trim().toLowerCase() === folder.folderName.trim().toLowerCase())
            ).length;

            return (
              <div
                key={folder.id}
                className="fmh-folder-card"
                onClick={() => {
                  setSelectedFolderId(folder.id);
                  setShowAllFoldersMobile(false);
                }}
                style={{
                  boxShadow: isSelected
                    ? "0 6px 20px rgba(37, 99, 235, 0.16)"
                    : undefined,
                  border: isSelected ? `1.5px solid ${folderColor}` : undefined,
                  borderBottom: isSelected ? `3px solid ${folderColor}` : undefined,
                }}
              >
                <div
                  className="fmh-folder-icon-wrap"
                  style={{
                    background: isSelected ? "#eff6ff" : "#f8fafc",
                    color: folderColor,
                    border: `1.5px solid ${folderColor}33`
                  }}
                >
                  <HiOutlineFolderOpen size={22} />
                </div>

                <div className="fmh-folder-info">
                  <h4
                    className="fmh-folder-name"
                    style={{
                      fontWeight: isSelected ? "700" : "600",
                      color: isSelected ? folderColor : "#1e293b",
                    }}
                  >
                    {folder.folderName}
                  </h4>

                  {folder.description && (
                    <p
                      style={{
                        margin: "1px 0 4px",
                        fontSize: "11px",
                        color: "#64748b",
                        lineHeight: "1.3",
                        textAlign: "center",
                        maxWidth: "100%",
                        display: "-webkit-box",
                        WebkitLineClamp: 1,
                        WebkitBoxOrient: "vertical",
                        overflow: "hidden",
                      }}
                      title={folder.description}
                    >
                      {folder.description}
                    </p>
                  )}

                  <div className="fmh-folder-badges">
                    <span style={{
                      fontSize: "10.5px",
                      background: isSelected ? `${folderColor}18` : "#f1f5f9",
                      color: isSelected ? folderColor : "#475569",
                      padding: "2px 7px",
                      borderRadius: "999px",
                      fontWeight: "700"
                    }}>
                      {folderFileCount} {folderFileCount === 1 ? "file" : "files"}
                    </span>
                    {folder.isCommon && (
                      <span style={{ fontSize: "10px", background: "#eef2ff", color: "#4f46e5", padding: "2px 6px", borderRadius: "999px", fontWeight: "600" }}>
                        Common
                      </span>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* ─── FILES LIST PANEL (ADMIN-STYLE RESPONSIVE CARDS) ─── */}
      <div className="fmh-files-panel">
        <div className="fmh-files-header">
          <div>
            <h3 style={{ margin: "0 0 3px 0", fontSize: "17px", fontWeight: "700", color: "#111827", display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
              <span>{CATEGORIES.find((c) => c.key === activeCategory)?.label || "Documents"}</span>
              <span style={{ color: "#9ca3af", fontWeight: "400" }}>/</span>
              <span style={{ color: "#2563eb" }}>
                {selectedFolderId === "ALL" ? "All Folders" : (folders.find((f) => String(f.id) === String(selectedFolderId))?.folderName || "Folder Files")}
              </span>
            </h3>
            <span style={{ fontSize: "12.5px", color: "#6b7280" }}>
              Showing {filteredFiles.length} {filteredFiles.length === 1 ? "document" : "documents"}
              {searchQuery ? ` matching "${searchQuery}"` : ""}
            </span>
          </div>
        </div>

        {loading ? (
          <div style={{ padding: "40px", textAlign: "center", color: "#9ca3af" }}>Loading files...</div>
        ) : filteredFiles.length === 0 ? (
          <div style={{ textAlign: "center", padding: "48px 16px", color: "#9ca3af" }}>
            <HiOutlineDocumentText size={44} color="#d1d5db" style={{ marginBottom: "10px" }} />
            <h4 style={{ margin: "0 0 6px", color: "#374151", fontSize: "15.5px" }}>No documents found</h4>
            <p style={{ margin: 0, fontSize: "13px" }}>
              {selectedFolderId !== "ALL" || activeCategory !== "ALL" || searchQuery
                ? "Try clearing filters or selecting another category/folder."
                : "Click 'Upload Document' above to submit files for CA verification."}
            </p>
          </div>
        ) : (
          <div className="fmh-files-list">
            <div className="fmh-files-table-head">
              <span>Document</span>
              <span>Uploaded By</span>
              <span>Folder &amp; Details</span>
              <span style={{ textAlign: "right" }}>Actions</span>
            </div>

            {filteredFiles.map((f) => {
              const todayStr = new Date().toLocaleDateString("en-CA");
              const hasPassedDate = typeof f.expired === "boolean" ? f.expired : Boolean(f.expirationDate && f.expirationDate < todayStr);
              const isBlockedExpired = hasPassedDate && !isMember;
              const uploaderName = f.userName || (f.direction === "UPLOADED_BY_CLIENT" ? "You (Client)" : "SKC Office");
              const isSelf = f.direction === "UPLOADED_BY_CLIENT" || (f.uploadedByRole === "CLIENT");
              const fileVisual = getFileVisualInfo(f.fileName);

              return (
                <div key={f.id} className="fmh-file-card">
                  {/* Column 1: Icon + Document Name + ID */}
                  <div className="fmh-file-main">
                    <div
                      className="fmh-file-icon-box"
                      style={{
                        background: fileVisual.bg,
                        color: fileVisual.color,
                        borderColor: fileVisual.border,
                      }}
                    >
                      {fileVisual.icon}
                    </div>
                    <div className="fmh-file-title-wrap">
                      <h4 className="fmh-file-name" title={f.fileName}>{f.fileName}</h4>
                      <div className="fmh-file-client-row">
                        <span style={{ color: "#64748b" }}>ID: #{f.id}</span>
                      </div>
                    </div>
                  </div>

                  {/* Column 2: Uploaded By & Created On */}
                  <div className="fmh-file-uploader">
                    <div className="fmh-file-uploader-row">
                      <span className="fmh-file-uploader-label">By:</span>
                      <span
                        style={{
                          display: "inline-flex",
                          alignItems: "center",
                          gap: "4px",
                          padding: "2px 8px",
                          borderRadius: "6px",
                          fontSize: "11.5px",
                          fontWeight: "600",
                          background: isSelf ? "#e0f2fe" : "#fef3c7",
                          color: isSelf ? "#0369a1" : "#b45309",
                        }}
                      >
                        {isSelf ? "👤" : "🏛️"} {uploaderName}
                      </span>
                    </div>
                    <div className="fmh-file-date-row">
                      <HiOutlineCalendarDays size={13} color="#9ca3af" style={{ flexShrink: 0 }} />
                      <span><strong style={{ color: "#334155", fontWeight: "600" }}>{formatDateTime(f.createdAt)}</strong></span>
                    </div>
                  </div>

                  {/* Column 3: Folder + Category + Expiry */}
                  <div className="fmh-file-badges">
                    <span style={{
                      padding: "4px 9px",
                      background: f.folderName ? "#fef3c7" : "#f1f5f9",
                      color: f.folderName ? "#92400e" : "#475569",
                      borderRadius: "6px",
                      fontSize: "11.5px",
                      fontWeight: "700",
                      display: "inline-flex",
                      alignItems: "center",
                      gap: "4px",
                      border: f.folderName ? "1px solid #fde68a" : "1px solid #e2e8f0"
                    }}>
                      <HiOutlineFolderOpen size={13} color={f.folderName ? "#d97706" : "#64748b"} />
                      {f.folderName || "General"}
                    </span>
                    <span style={{ padding: "4px 8px", background: "#e0e7ff", color: "#3730a3", borderRadius: "6px", fontSize: "11px", fontWeight: "700", letterSpacing: "0.2px" }}>
                      {f.category}
                    </span>

                    {isMember && hasPassedDate ? (
                      <span style={{ padding: "4px 8px", background: "#fef3c7", color: "#92400e", borderRadius: "6px", fontSize: "11px", fontWeight: "700" }}>
                        🌟 VIP No Expiry
                      </span>
                    ) : isBlockedExpired ? (
                      <span style={{ padding: "4px 8px", background: "#fee2e2", color: "#991b1b", borderRadius: "6px", fontSize: "11px", fontWeight: "600" }}>
                        Expired ({f.expirationDate})
                      </span>
                    ) : (
                      <span style={{ color: "#64748b", fontSize: "11.5px", display: "inline-flex", alignItems: "center", gap: "3px" }}>
                        <HiOutlineClock size={13} />
                        {f.expirationDate ? `Until ${f.expirationDate}` : "No expiry"}
                      </span>
                    )}
                  </div>

                  {/* Column 4: Actions */}
                  <div className="fmh-file-actions">
                    <button
                      type="button"
                      className="fmh-action-btn fmh-btn-view"
                      onClick={() => handleClientViewFile(f)}
                      title="View Document Preview"
                    >
                      <HiOutlineEye size={14} /> View
                    </button>

                    <button
                      type="button"
                      className="fmh-action-btn fmh-btn-share"
                      onClick={() => openShareModal(f)}
                      title="Share via WhatsApp or Email"
                    >
                      <FaShareAlt size={12} /> Share
                    </button>

                    {isBlockedExpired ? (
                      <button
                        type="button"
                        className="fmh-action-btn fmh-btn-warn"
                        onClick={() => handleRequestExtension(f.id)}
                        disabled={f.extensionRequested}
                        style={{ opacity: f.extensionRequested ? 0.65 : 1, cursor: f.extensionRequested ? "default" : "pointer" }}
                      >
                        <HiOutlineClock size={14} />
                        {f.extensionRequested ? "Pending" : "Extend"}
                      </button>
                    ) : (
                      <button
                        type="button"
                        className="fmh-action-btn fmh-btn-download"
                        onClick={() => handleDownload(f.id, f.fileName)}
                      >
                        <HiOutlineArrowDownTray size={14} /> Download
                      </button>
                    )}

                    <button
                      type="button"
                      className="fmh-action-btn fmh-btn-rename"
                      onClick={() => openRenameModal(f)}
                      title="Rename File"
                    >
                      <HiOutlinePencilSquare size={14} /> Rename
                    </button>

                    <button
                      type="button"
                      className="fmh-action-btn fmh-btn-delete"
                      onClick={() => handleDelete(f.id)}
                      title="Delete File"
                    >
                      <HiOutlineTrash size={14} /> Delete
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>


      {/* Upload Modal */}
      {showUpload && (
        <div className="fmh-modal-overlay" style={{
          position: "fixed",
          inset: 0,
          background: "rgba(0, 0, 0, 0.78)",
          backdropFilter: "blur(6px)",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          zIndex: 100,
        }}>
          <div className="fmh-modal-card" style={{
            background: "#090d16",
            border: "1px solid rgba(255, 255, 255, 0.12)",
            borderRadius: "18px",
            width: "100%",
            maxWidth: "460px",
            boxShadow: "0 25px 60px rgba(0, 0, 0, 0.8)",
            color: "#ffffff",
          }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "16px" }}>
              <h3 style={{ margin: 0, fontSize: "18px", fontWeight: "800", color: "#ffffff" }}>
                Upload Document to SKC Office
              </h3>
              <button
                type="button"
                onClick={() => setShowUpload(false)}
                style={{
                  background: "rgba(255, 255, 255, 0.08)",
                  border: "none",
                  borderRadius: "8px",
                  padding: "6px",
                  cursor: "pointer",
                  color: "#ffffff",
                }}
              >
                <HiOutlineXMark size={20} />
              </button>
            </div>

            <form onSubmit={handleClientUpload} style={{ display: "flex", flexDirection: "column", gap: "14px" }}>
              <div>
                <label style={{ fontSize: "13px", fontWeight: "700", display: "block", marginBottom: "6px", color: "#e2e8f0" }}>Choose File</label>
                <input
                  type="file"
                  required={!uploadFile}
                  onChange={(e) => {
                    const f = e.target.files[0];
                    setUploadFile(f || null);
                    if (f) setCustomUploadFileName(f.name);
                  }}
                  style={{
                    width: "100%",
                    boxSizing: "border-box",
                    padding: "10px",
                    background: "#151d2f",
                    border: "1px solid rgba(255, 255, 255, 0.18)",
                    borderRadius: "10px",
                    color: "#ffffff",
                  }}
                />
              </div>

              {uploadFile && (
                <div style={{
                  background: "#151d2f",
                  border: "1px solid rgba(255, 255, 255, 0.12)",
                  borderRadius: "10px",
                  padding: "12px",
                }}>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "8px" }}>
                    <span style={{ fontSize: "11px", fontWeight: "700", color: "#94a3b8", textTransform: "uppercase" }}>
                      Selected File Properties
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setUploadFile(null);
                        setCustomUploadFileName("");
                      }}
                      style={{
                        background: "rgba(239, 68, 68, 0.15)",
                        color: "#ef4444",
                        border: "1px solid rgba(239, 68, 68, 0.3)",
                        borderRadius: "6px",
                        padding: "3px 8px",
                        fontSize: "12px",
                        fontWeight: "600",
                        cursor: "pointer",
                        display: "inline-flex",
                        alignItems: "center",
                        gap: "4px"
                      }}
                      title="Discard file"
                    >
                      <HiOutlineTrash size={12} /> Discard
                    </button>
                  </div>

                  <div style={{ marginBottom: "6px" }}>
                    <label style={{ fontSize: "12px", fontWeight: "600", color: "#e2e8f0", display: "block", marginBottom: "4px" }}>
                      Rename Before Upload (Optional):
                    </label>
                    <input
                      type="text"
                      value={customUploadFileName}
                      onChange={(e) => setCustomUploadFileName(e.target.value)}
                      placeholder="Custom file name..."
                      style={{
                        width: "100%",
                        padding: "8px 10px",
                        background: "#090d16",
                        border: "1px solid rgba(255, 255, 255, 0.2)",
                        color: "#ffffff",
                        borderRadius: "6px",
                        fontSize: "13px",
                        outline: "none",
                        boxSizing: "border-box",
                      }}
                    />
                  </div>
                  <span style={{ fontSize: "11px", color: "#94a3b8" }}>
                    Original: {uploadFile.name} ({(uploadFile.size / 1024).toFixed(1)} KB)
                  </span>
                </div>
              )}

              <div>
                <label style={{ fontSize: "13px", fontWeight: "700", display: "block", marginBottom: "6px", color: "#e2e8f0" }}>Document Category</label>
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  style={{
                    width: "100%",
                    padding: "10px",
                    background: "#151d2f",
                    border: "1px solid rgba(255, 255, 255, 0.18)",
                    borderRadius: "8px",
                    color: "#ffffff",
                    outline: "none",
                  }}
                >
                  <option value="COMPLIANCE" style={{ background: "#151d2f", color: "#fff" }}>Compliance / Proof</option>
                  <option value="FINANCIAL" style={{ background: "#151d2f", color: "#fff" }}>Financial Statements</option>
                  <option value="GST" style={{ background: "#151d2f", color: "#fff" }}>GST Supporting Files</option>
                  <option value="TAX" style={{ background: "#151d2f", color: "#fff" }}>Tax Forms</option>
                  <option value="OTHER" style={{ background: "#151d2f", color: "#fff" }}>Other Documents</option>
                </select>
              </div>

              <div>
                <label style={{ fontSize: "13px", fontWeight: "700", display: "block", marginBottom: "6px", color: "#e2e8f0" }}>
                  Destination Folder (Optional)
                </label>
                <select
                  value={uploadFolderId}
                  onChange={(e) => {
                    const val = e.target.value;
                    setUploadFolderId(val);
                    const match = folders.find((f) => String(f.id) === String(val));
                    setUploadFolderName(match ? match.folderName : "");
                  }}
                  style={{
                    width: "100%",
                    padding: "10px",
                    background: "#151d2f",
                    border: "1px solid rgba(255, 255, 255, 0.18)",
                    borderRadius: "8px",
                    color: "#ffffff",
                    outline: "none",
                  }}
                >
                  <option value="" style={{ background: "#151d2f", color: "#fff" }}>-- Root / General Documents --</option>
                  {folders.map((fld) => (
                    <option key={fld.id} value={fld.id} style={{ background: "#151d2f", color: "#fff" }}>
                      📁 {fld.folderName} {fld.isCommon ? "(Common Office Folder)" : "(Your Allocated Folder)"}
                    </option>
                  ))}
                </select>
                <span style={{ fontSize: "11px", color: "#94a3b8", marginTop: "4px", display: "block" }}>
                  Upload to an allocated folder or common office repository.
                </span>
              </div>

              {/* Real-time File Upload Tracking Progress Bar with Animations */}
              <FileUploadProgress
                progress={uploadProgress}
                loadedBytes={uploadBytes.loaded}
                totalBytes={uploadBytes.total}
                phase={uploadPhase}
                fileName={customUploadFileName || uploadFile?.name}
                destination={uploadFolderName ? `Folder: ${uploadFolderName}` : "General Documents"}
                errorMessage={uploadErrorMsg}
                onCancel={handleCancelClientUpload}
                onRetry={handleClientUpload}
                theme="dark"
              />

              <div className="fmh-modal-footer" style={{ display: "flex", justifyContent: "flex-end", gap: "10px", marginTop: "14px" }}>
                <button
                  type="button"
                  disabled={uploading}
                  onClick={() => {
                    if (uploading) return;
                    setShowUpload(false);
                    setUploadPhase("IDLE");
                    setUploadProgress(0);
                  }}
                  style={{
                    padding: "9px 18px",
                    background: "rgba(255, 255, 255, 0.08)",
                    color: uploading ? "rgba(255,255,255,0.4)" : "#ffffff",
                    border: "none",
                    borderRadius: "8px",
                    cursor: uploading ? "not-allowed" : "pointer",
                    fontWeight: "600",
                    fontSize: "13px",
                  }}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={uploading}
                  style={{
                    padding: "9px 20px",
                    background: uploading
                      ? "rgba(37, 99, 235, 0.5)"
                      : "linear-gradient(135deg, #2563eb, #3b82f6)",
                    color: "#fff",
                    border: "none",
                    borderRadius: "8px",
                    cursor: uploading ? "not-allowed" : "pointer",
                    fontWeight: "700",
                    fontSize: "13px",
                    display: "flex",
                    alignItems: "center",
                    gap: "6px",
                    boxShadow: uploading ? "none" : "0 4px 14px rgba(37, 99, 235, 0.45)",
                  }}
                >
                  <HiOutlineArrowUpTray size={16} />
                  {uploadPhase === "PROCESSING"
                    ? "Securing in AWS S3..."
                    : uploading
                    ? `Uploading (${uploadProgress}%)`
                    : "Upload Document"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Rename Document Modal */}
      {renamingFile && (
        <div className="fmh-modal-overlay" style={{
          position: "fixed",
          inset: 0,
          background: "rgba(0, 0, 0, 0.78)",
          backdropFilter: "blur(6px)",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          zIndex: 1000,
        }}>
          <div className="fmh-modal-card" style={{
            background: "#090d16",
            border: "1px solid rgba(255, 255, 255, 0.12)",
            borderRadius: "18px",
            width: "100%",
            maxWidth: "460px",
            boxShadow: "0 25px 60px rgba(0, 0, 0, 0.8)",
            color: "#ffffff",
          }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "16px" }}>
              <h3 style={{ margin: 0, fontSize: "18px", fontWeight: "800", color: "#ffffff", display: "flex", alignItems: "center", gap: "8px" }}>
                <HiOutlinePencilSquare size={22} color="var(--primary, #3b82f6)" /> Rename Document
              </h3>
              <button
                type="button"
                onClick={() => setRenamingFile(null)}
                style={{
                  background: "rgba(255, 255, 255, 0.08)",
                  border: "none",
                  borderRadius: "8px",
                  padding: "6px",
                  cursor: "pointer",
                  color: "#ffffff",
                }}
              >
                <HiOutlineXMark size={20} />
              </button>
            </div>

            <p style={{ margin: "0 0 16px 0", fontSize: "13px", color: "#94a3b8" }}>
              Enter the new name for this document. Original file extension will be preserved if omitted.
            </p>

            <form onSubmit={handleRenameSubmit} style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
              <div>
                <label style={{ display: "block", fontSize: "13px", fontWeight: "700", color: "#e2e8f0", marginBottom: "6px" }}>
                  New Document Name *
                </label>
                <input
                  type="text"
                  required
                  value={newFileName}
                  onChange={(e) => setNewFileName(e.target.value)}
                  placeholder="e.g. My_GST_Filing_2026.pdf"
                  style={{
                    width: "100%",
                    boxSizing: "border-box",
                    padding: "10px 14px",
                    background: "#151d2f",
                    border: "1px solid rgba(255, 255, 255, 0.18)",
                    color: "#ffffff",
                    borderRadius: "10px",
                    fontSize: "14px",
                    outline: "none",
                  }}
                />
              </div>

              <div className="fmh-modal-footer" style={{ display: "flex", justifyContent: "flex-end", gap: "10px" }}>
                <button
                  type="button"
                  onClick={() => setRenamingFile(null)}
                  style={{
                    padding: "10px 16px",
                    background: "rgba(255, 255, 255, 0.08)",
                    border: "none",
                    borderRadius: "10px",
                    color: "#ffffff",
                    fontWeight: "600",
                    fontSize: "13px",
                    cursor: "pointer",
                  }}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={renaming}
                  style={{
                    padding: "10px 20px",
                    background: "var(--primary, #2563eb)",
                    border: "none",
                    borderRadius: "10px",
                    color: "#fff",
                    fontWeight: "700",
                    fontSize: "13px",
                    cursor: renaming ? "not-allowed" : "pointer",
                  }}
                >
                  {renaming ? "Renaming..." : "Save New Name"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
      {/* ─── CLIENT INLINE DOCUMENT VIEWER POPUP MODAL ─── */}
      {viewingFile && (
        <div className="fmh-modal-overlay" style={{
          position: "fixed",
          inset: 0,
          background: "rgba(15, 23, 42, 0.75)",
          backdropFilter: "blur(6px)",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          zIndex: 1200,
        }}>
          <div className="fmh-viewer-card" style={{
            background: "#fff",
            borderRadius: "18px",
            maxWidth: "900px",
            width: "100%",
            height: "85vh",
            display: "flex",
            flexDirection: "column",
            boxShadow: "0 25px 60px rgba(0,0,0,0.4)",
            overflow: "hidden"
          }}>
            <div style={{
              padding: "16px 20px",
              background: "#1e293b",
              color: "#fff",
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center"
            }}>
              <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
                <span style={{ fontSize: "20px" }}>📄</span>
                <div>
                  <h4 style={{ margin: 0, fontSize: "16px", fontWeight: "700" }}>{viewingFile.fileName}</h4>
                  <span style={{ fontSize: "12px", color: "#94a3b8" }}>
                    Category: {viewingFile.category} • Folder: {viewingFile.folderName || "General"}
                  </span>
                </div>
              </div>
              <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
                <button
                  onClick={() => handleDownload(viewingFile.id, viewingFile.fileName)}
                  style={{
                    padding: "6px 12px",
                    background: "#2563eb",
                    color: "#fff",
                    border: "none",
                    borderRadius: "6px",
                    fontSize: "12px",
                    fontWeight: "600",
                    cursor: "pointer",
                    display: "flex",
                    alignItems: "center",
                    gap: "4px"
                  }}
                >
                  <HiOutlineArrowDownTray size={14} /> Download
                </button>
                <button
                  onClick={() => setViewingFile(null)}
                  style={{ background: "transparent", border: "none", color: "#cbd5e1", cursor: "pointer" }}
                >
                  <HiOutlineXMark size={24} />
                </button>
              </div>
            </div>

            <div style={{ flex: 1, background: "#f8fafc", display: "flex", alignItems: "center", justifyContent: "center", overflow: "hidden" }}>
              {viewingFile.url && (
                <iframe
                  src={viewingFile.url}
                  title={viewingFile.fileName}
                  style={{ width: "100%", height: "100%", border: "none" }}
                />
              )}
            </div>
          </div>
        </div>
      )}

      {/* ─── CLIENT DOCUMENT SHARING MODAL (WHATSAPP & GMAIL / OWN EMAIL) ─── */}
      {showShareModal && sharingFile && (
        <div className="fmh-modal-overlay" style={{
          position: "fixed",
          inset: 0,
          background: "rgba(15, 23, 42, 0.65)",
          backdropFilter: "blur(6px)",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          zIndex: 1200,
        }}>
          <div style={{
            background: "#fff",
            borderRadius: "20px",
            maxWidth: "540px",
            width: "100%",
            maxHeight: "90vh",
            overflowY: "auto",
            boxShadow: "0 25px 60px rgba(0,0,0,0.35)",
          }}>
            <div style={{
              padding: "20px 24px",
              background: "linear-gradient(135deg, #f5f3ff, #ede9fe)",
              borderBottom: "1px solid #ddd6fe",
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center"
            }}>
              <div>
                <h3 style={{ margin: 0, fontSize: "18px", fontWeight: "700", color: "#5b21b6", display: "flex", alignItems: "center", gap: "8px" }}>
                  <FaShareAlt size={18} color="#7c3aed" /> Share Your Document
                </h3>
                <span style={{ fontSize: "13px", color: "#6d28d9" }}>
                  {sharingFile.fileName}
                </span>
              </div>
              <button
                onClick={() => setShowShareModal(false)}
                style={{ background: "transparent", border: "none", cursor: "pointer", color: "#9ca3af" }}
              >
                <HiOutlineXMark size={22} />
              </button>
            </div>

            <div style={{ padding: "24px", display: "flex", flexDirection: "column", gap: "16px" }}>
              {/* WhatsApp Share Card */}
              <div style={{
                background: "#f0fdf4",
                border: "1.5px solid #bbf7d0",
                borderRadius: "14px",
                padding: "16px",
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                flexWrap: "wrap",
                gap: "12px"
              }}>
                <div style={{ display: "flex", alignItems: "center", gap: "12px" }}>
                  <div style={{
                    width: "42px",
                    height: "42px",
                    borderRadius: "10px",
                    background: "#22c55e",
                    color: "#fff",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center"
                  }}>
                    <FaWhatsapp size={22} />
                  </div>
                  <div>
                    <strong style={{ fontSize: "14px", color: "#166534", display: "block" }}>
                      Send via WhatsApp
                    </strong>
                    <span style={{ fontSize: "12px", color: "#15803d" }}>
                      Quickly share document details and portal access.
                    </span>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => handleWhatsAppShare(sharingFile)}
                  style={{
                    padding: "9px 16px",
                    background: "#22c55e",
                    color: "#fff",
                    border: "none",
                    borderRadius: "8px",
                    fontWeight: "700",
                    fontSize: "13px",
                    cursor: "pointer",
                    display: "inline-flex",
                    alignItems: "center",
                    gap: "6px"
                  }}
                >
                  <FaWhatsapp size={15} /> WhatsApp
                </button>
              </div>

              {/* Gmail / Personal Email Option */}
              <div style={{
                background: "#f8fafc",
                border: "1.5px solid #e2e8f0",
                borderRadius: "14px",
                padding: "16px",
                display: "flex",
                flexDirection: "column",
                gap: "12px"
              }}>
                <div style={{ display: "flex", alignItems: "center", gap: "12px" }}>
                  <div style={{
                    width: "42px",
                    height: "42px",
                    borderRadius: "10px",
                    background: "#ea4335",
                    color: "#fff",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center"
                  }}>
                    <FaEnvelope size={20} />
                  </div>
                  <div>
                    <strong style={{ fontSize: "14px", color: "#1e293b", display: "block" }}>
                      Send from Your Email / Gmail
                    </strong>
                    <span style={{ fontSize: "12px", color: "#64748b" }}>
                      Compose from your personal email client with prefilled document details.
                    </span>
                  </div>
                </div>

                <div style={{ display: "flex", gap: "10px", marginTop: "4px", flexWrap: "wrap" }}>
                  <button
                    type="button"
                    onClick={() => handleGmailWebShare(sharingFile)}
                    style={{
                      flex: 1,
                      padding: "10px 14px",
                      background: "#fff",
                      border: "1.5px solid #cbd5e1",
                      borderRadius: "8px",
                      fontWeight: "700",
                      fontSize: "13px",
                      color: "#ea4335",
                      cursor: "pointer",
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      gap: "6px"
                    }}
                  >
                    Open in Gmail Web
                  </button>
                  <button
                    type="button"
                    onClick={() => handleEmailShare(sharingFile)}
                    style={{
                      flex: 1,
                      padding: "10px 14px",
                      background: "#2563eb",
                      color: "#fff",
                      border: "none",
                      borderRadius: "8px",
                      fontWeight: "700",
                      fontSize: "13px",
                      cursor: "pointer",
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      gap: "6px"
                    }}
                  >
                    Open Default Email App
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
      <MembershipOpeningSoonModal
        isOpen={showOpeningSoonModal}
        onClose={() => setShowOpeningSoonModal(false)}
      />
    </div>
  );
}
