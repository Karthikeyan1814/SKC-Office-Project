import { useState, useEffect, useMemo, useRef } from "react";
import { useNavigate } from "react-router-dom";
import api from "../../api/axiosInstance";
import toast from "react-hot-toast";
import "../../styles/BillingPage.css";
import {
  HiOutlineArrowLeft,
  HiOutlineMagnifyingGlass,
  HiOutlineSparkles,
  HiOutlineCalendarDays,
  HiOutlineEye,
  HiOutlineArrowDownTray,
  HiOutlinePrinter,
  HiOutlineEnvelope,
  HiOutlineDocumentText,
  HiOutlineUser,
  HiOutlineBuildingOffice2,
  HiOutlineXMark,
  HiOutlineBanknotes,
  HiOutlineCheckCircle,
} from "react-icons/hi2";
import { FaWhatsapp } from "react-icons/fa";
import { escapeHtml } from "../../utils/billingPrintTemplate";
import {
  buildClientTransactionReport,
  buildTransactionHistoryPrintHtml,
  formatINR,
  normalizeArchiveDoc,
  docBelongsToClient,
  TRANSACTION_REPORT_PALETTES,
} from "../../utils/transactionHistoryHelper";
import {
  shareViaWhatsApp,
  shareViaEmail,
  generateVectorPdfBlob,
  downloadVectorPdf,
} from "../../utils/whatsappShareHelper";

const DEFAULT_FIRM = {
  name: "Sri Kathiravan & Co.",
  subTitle: "Tax, Audit & Financial Advisory Consultants",
  address: "No. 42, Commercial Complex, Gandhi Road",
  city: "Salem, Tamil Nadu - 636007",
  phone: "+91 88257 50992",
  email: "contact@srikathiravan.com",
  gstin: "33AAAAA0000A1Z5",
  pan: "AAAAA0000A",
};

export default function TransactionHistoryPage() {
  const navigate = useNavigate();
  const dropdownRef = useRef(null);

  const [firm, setFirm] = useState(() => {
    try {
      const saved = localStorage.getItem("skc_firm_info");
      if (saved) return { ...DEFAULT_FIRM, ...JSON.parse(saved) };
    } catch (err) {
      void err;
    }
    return DEFAULT_FIRM;
  });

  const [clients, setClients] = useState([]);
  const [archiveDocs, setArchiveDocs] = useState([]);
  const [loadingData, setLoadingData] = useState(true);

  const [clientQuery, setClientQuery] = useState("");
  const [showSuggestions, setShowSuggestions] = useState(false);
  const [selectedClient, setSelectedClient] = useState(null);

  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");

  const [generatedReport, setGeneratedReport] = useState(null);
  const [selectedPalette, setSelectedPalette] = useState("violet");
  const [isPreviewModalOpen, setIsPreviewModalOpen] = useState(false);
  const [busyAction, setBusyAction] = useState("");

  const activeTheme = TRANSACTION_REPORT_PALETTES[selectedPalette] || TRANSACTION_REPORT_PALETTES.violet;

  useEffect(() => {
    let mounted = true;
    async function loadInitialData() {
      try {
        const [firmRes, clientsRes, archiveRes] = await Promise.allSettled([
          api.get("/Public/FirmDetails"),
          api.get("/Admin/FileManagement/Clients"),
          api.get("/Admin/Billing/Archive"),
        ]);

        if (!mounted) return;

        if (firmRes.status === "fulfilled" && firmRes.value.data) {
          setFirm((prev) => ({ ...prev, ...firmRes.value.data }));
        }

        const loadedClients =
          clientsRes.status === "fulfilled" && Array.isArray(clientsRes.value.data)
            ? clientsRes.value.data
            : [];

        let loadedDocs =
          archiveRes.status === "fulfilled" && Array.isArray(archiveRes.value.data)
            ? archiveRes.value.data.map(normalizeArchiveDoc)
            : [];

        if (loadedDocs.length === 0) {
          try {
            const localRaw = localStorage.getItem("skc_billing_archive");
            if (localRaw) {
              const parsed = JSON.parse(localRaw);
              if (Array.isArray(parsed)) loadedDocs = parsed.map(normalizeArchiveDoc);
            }
          } catch (err) {
            void err;
          }
        }

        setClients(loadedClients);
        setArchiveDocs(loadedDocs);
      } finally {
        if (mounted) setLoadingData(false);
      }
    }

    loadInitialData();
    return () => {
      mounted = false;
    };
  }, []);

  useEffect(() => {
    const handleOutside = (e) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target)) {
        setShowSuggestions(false);
      }
    };
    document.addEventListener("mousedown", handleOutside);
    return () => document.removeEventListener("mousedown", handleOutside);
  }, []);

  // Merge registered directory clients with any archive-only clients so suggestions always cover everyone
  const mergedClients = useMemo(() => {
    const map = new Map();
    clients.forEach((c) => {
      const key = (c.mobile || c.email || c.name || String(c.id)).toLowerCase().trim();
      map.set(key, c);
    });
    archiveDocs.forEach((d) => {
      if (d.isArchived || !d.clientName) return;
      const key = (d.clientMobile || d.clientEmail || d.clientName).toLowerCase().trim();
      if (!map.has(key)) {
        map.set(key, {
          id: d.clientId || null,
          name: d.clientName,
          legalname: d.clientLegalName || "",
          mobile: d.clientMobile || "",
          email: d.clientEmail || "",
          gstnumber: d.clientGstin || "",
          location: d.clientAddress || "",
        });
      }
    });

    return Array.from(map.values()).map((c) => {
      const count = archiveDocs.filter((d) => docBelongsToClient(d, c)).length;
      return { ...c, docCount: count };
    }).sort((a, b) => (b.docCount - a.docCount) || (a.name || "").localeCompare(b.name || ""));
  }, [clients, archiveDocs]);

  const suggestedClients = useMemo(() => {
    const q = clientQuery.trim().toLowerCase();
    if (!q) return mergedClients.slice(0, 20);
    return mergedClients.filter((c) => {
      return (
        (c.name || "").toLowerCase().includes(q) ||
        (c.legalname || "").toLowerCase().includes(q) ||
        (c.mobile || "").toLowerCase().includes(q) ||
        (c.email || "").toLowerCase().includes(q) ||
        (c.gstnumber || "").toLowerCase().includes(q)
      );
    }).slice(0, 20);
  }, [mergedClients, clientQuery]);

  const handlePickClient = (clientObj) => {
    setSelectedClient(clientObj);
    setClientQuery(`${clientObj.name}${clientObj.mobile ? ` (${clientObj.mobile})` : ""}`);
    setShowSuggestions(false);
  };

  const handleViewTransactions = () => {
    let target = selectedClient;
    if (!target && clientQuery.trim()) {
      const exactMatch = suggestedClients[0];
      if (exactMatch) {
        target = exactMatch;
        setSelectedClient(exactMatch);
      }
    }
    if (!target) {
      toast.error("Please search and select a client first.");
      setShowSuggestions(true);
      return;
    }
    if (fromDate && toDate && fromDate > toDate) {
      toast.error("'From Date' cannot be later than 'To Date'.");
      return;
    }

    const report = buildClientTransactionReport({
      docs: archiveDocs,
      client: target,
      fromDate,
      toDate,
    });

    setGeneratedReport(report);
    if (report.dateGroups.length === 0) {
      toast("No filed transactions matched this client and date range.", { icon: "ℹ️" });
    } else {
      toast.success(`Loaded ${report.summary.totalTransactions} transaction(s) for ${target.name}`);
    }
  };

  const reportHtml = useMemo(() => {
    if (!generatedReport) return "";
    return buildTransactionHistoryPrintHtml(generatedReport, firm, selectedPalette);
  }, [generatedReport, firm, selectedPalette]);

  const reportFileName = useMemo(() => {
    if (!generatedReport) return "Transaction_Report.pdf";
    const safeName = (generatedReport.client?.name || "Client")
      .replace(/[^a-zA-Z0-9_-]+/g, "_")
      .replace(/^_+|_+$/g, "");
    return `Transaction_Report_${safeName || "Client"}_${generatedReport.fromDateLabel}_to_${generatedReport.toDateLabel}.pdf`;
  }, [generatedReport]);

  const handlePrint = () => {
    if (!reportHtml) return;
    const printWin = window.open("", "_blank", "width=1100,height=850");
    if (!printWin) {
      toast.error("Please allow popups to print the Transaction Report.");
      return;
    }
    const title = `Transaction Report - ${generatedReport.client?.name || "Client"}`;
    printWin.document.write(`
      <!DOCTYPE html>
      <html lang="en">
        <head>
          <meta charset="UTF-8" />
          <title>${escapeHtml(title)}</title>
          <link rel="preconnect" href="https://fonts.googleapis.com" />
          <link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800;900&display=swap" rel="stylesheet" />
          <style>
            @page { size: A4 portrait; margin: 10mm; }
            * { box-sizing: border-box !important; -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; }
            html, body { margin: 0; padding: 0; background: #fff; font-family: 'Inter', sans-serif; }
          </style>
        </head>
        <body>
          <div style="max-width: 196mm; margin: 0 auto;">
            ${reportHtml}
          </div>
          <script>
            setTimeout(() => { window.print(); }, 450);
          </script>
        </body>
      </html>
    `);
    printWin.document.close();
  };

  const handleDownloadPdf = async () => {
    if (!reportHtml) return;
    setBusyAction("download");
    try {
      await downloadVectorPdf(reportHtml, false, reportFileName);
      toast.success("Transaction Report PDF downloaded!");
    } catch {
      toast.error("Failed to generate PDF. Please try Print -> Save as PDF.");
    } finally {
      setBusyAction("");
    }
  };

  const handleWhatsAppShare = async () => {
    if (!reportHtml) return;
    setBusyAction("whatsapp");
    try {
      const pdfBlob = await generateVectorPdfBlob(reportHtml, false);
      await shareViaWhatsApp({
        fileBlob: pdfBlob,
        fileName: reportFileName,
        phone: generatedReport.client?.mobile || "",
      });
    } catch {
      toast.error("Unable to prepare WhatsApp share. Try downloading the PDF instead.");
    } finally {
      setBusyAction("");
    }
  };

  const handleEmailShare = async () => {
    if (!reportHtml) return;
    setBusyAction("email");
    try {
      const pdfBlob = await generateVectorPdfBlob(reportHtml, false);
      await shareViaEmail({
        fileBlob: pdfBlob,
        fileName: reportFileName,
        email: generatedReport.client?.email || "",
        subject: `Transaction Report (${generatedReport.fromDateLabel} to ${generatedReport.toDateLabel}) - ${firm.name}`,
        body: `Dear ${generatedReport.client?.name || "Client"},\n\nPlease find your Transaction Report for ${generatedReport.fromDateLabel} to ${generatedReport.toDateLabel}.\n\nTotal Net Amount: ₹ ${formatINR(generatedReport.summary.totalNetAmount)}\nTotal Amount Paid: ₹ ${formatINR(generatedReport.summary.totalPaidAmount)}\nClosing Balance Need to Pay: ₹ ${formatINR(generatedReport.summary.closingBalanceNeedToPay)}\n\nRegards,\n${firm.name}`,
      });
    } catch {
      toast.error("Unable to prepare Email share.");
    } finally {
      setBusyAction("");
    }
  };

  return (
    <div className="billing-page-container">
      {/* Top Header */}
      <div className="billing-dash-header">
        <div className="billing-title-box">
          <div style={{ display: "flex", alignItems: "center", gap: "10px", marginBottom: "4px" }}>
            <button
              type="button"
              className="btn-billing-action"
              onClick={() => navigate("/Admin/Billing")}
              style={{ background: "#ffffff", padding: "7px 12px" }}
            >
              <HiOutlineArrowLeft size={16} />
              Back to Invoices
            </button>
          </div>
          <h1>
            <HiOutlineDocumentText size={24} color="#1e40af" />
            Client Transaction History Ledger
          </h1>
          <p>
            Filter filed invoices & cross-date payment receipts by client and date range, then View, Print, Download PDF, or Share
          </p>
        </div>

        {generatedReport && (
          <div style={{ display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
            <button
              type="button"
              className="btn-billing-action"
              onClick={() => setIsPreviewModalOpen(true)}
              style={{ background: "#eff6ff", color: "#1d4ed8", borderColor: "#bfdbfe" }}
            >
              <HiOutlineEye size={16} />
              View
            </button>
            <button
              type="button"
              className="btn-billing-action primary-download"
              disabled={busyAction === "download"}
              onClick={handleDownloadPdf}
            >
              <HiOutlineArrowDownTray size={16} />
              {busyAction === "download" ? "Generating..." : "Download PDF"}
            </button>
            <button
              type="button"
              className="btn-billing-action primary-print"
              onClick={handlePrint}
            >
              <HiOutlinePrinter size={16} />
              Print
            </button>
            <button
              type="button"
              className="btn-billing-action primary-whatsapp"
              disabled={busyAction === "whatsapp"}
              onClick={handleWhatsAppShare}
            >
              <FaWhatsapp size={15} />
              {busyAction === "whatsapp" ? "Preparing..." : "Share WhatsApp"}
            </button>
            <button
              type="button"
              className="btn-billing-action"
              disabled={busyAction === "email"}
              onClick={handleEmailShare}
              style={{ background: "#0284c7", color: "#ffffff", borderColor: "#0284c7" }}
            >
              <HiOutlineEnvelope size={16} />
              {busyAction === "email" ? "Preparing..." : "Share Email"}
            </button>
          </div>
        )}
      </div>

      {/* Filter & Client Search Card */}
      <div
        className="billing-editor-card"
        style={{ marginBottom: "20px", padding: "18px 20px", overflow: "visible", position: "relative", zIndex: 20 }}
      >
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit, minmax(210px, 1fr))",
            gap: "14px",
            alignItems: "end",
          }}
        >
          {/* Client Search with Suggest Button */}
          <div ref={dropdownRef} style={{ gridColumn: "span 2", minWidth: "260px", position: "relative" }}>
            <label style={{ display: "block", fontSize: "12px", fontWeight: 700, color: "#334155", marginBottom: "6px" }}>
              Client Search (Name / Office / Mobile / Email / GSTIN) *
            </label>
            <div style={{ display: "flex", gap: "8px", alignItems: "center" }}>
              <div style={{ position: "relative", flex: 1 }}>
                <HiOutlineMagnifyingGlass
                  size={17}
                  style={{ position: "absolute", left: "12px", top: "50%", transform: "translateY(-50%)", color: "#64748b" }}
                />
                <input
                  type="text"
                  value={clientQuery}
                  onFocus={() => setShowSuggestions(true)}
                  onChange={(e) => {
                    setClientQuery(e.target.value);
                    setSelectedClient(null);
                    setShowSuggestions(true);
                  }}
                  placeholder={loadingData ? "Loading clients..." : "Type client name, mobile, email, or GSTIN..."}
                  style={{
                    width: "100%",
                    padding: "10px 36px 10px 36px",
                    borderRadius: "10px",
                    border: "1.5px solid #cbd5e1",
                    fontSize: "13.5px",
                    outline: "none",
                  }}
                />
                {clientQuery && (
                  <button
                    type="button"
                    onClick={() => {
                      setClientQuery("");
                      setSelectedClient(null);
                      setShowSuggestions(true);
                    }}
                    title="Clear search"
                    style={{
                      position: "absolute",
                      right: "10px",
                      top: "50%",
                      transform: "translateY(-50%)",
                      background: "transparent",
                      border: "none",
                      color: "#94a3b8",
                      cursor: "pointer",
                    }}
                  >
                    <HiOutlineXMark size={16} />
                  </button>
                )}
              </div>

              <button
                type="button"
                className="btn-billing-action"
                onClick={() => setShowSuggestions((prev) => !prev)}
                style={{
                  background: showSuggestions ? "#1e40af" : "#f8fafc",
                  color: showSuggestions ? "#ffffff" : "#1e40af",
                  borderColor: "#bfdbfe",
                  whiteSpace: "nowrap",
                  padding: "10px 14px",
                }}
              >
                <HiOutlineSparkles size={16} />
                Suggestions ({suggestedClients.length})
              </button>
            </div>

            {showSuggestions && (
              <div
                style={{
                  position: "absolute",
                  top: "calc(100% + 6px)",
                  left: 0,
                  right: 0,
                  background: "#ffffff",
                  border: "1.5px solid #cbd5e1",
                  borderRadius: "12px",
                  boxShadow: "0 18px 40px rgba(15, 23, 42, 0.16)",
                  maxHeight: "300px",
                  overflowY: "auto",
                  zIndex: 99,
                }}
              >
                {suggestedClients.length === 0 ? (
                  <div style={{ padding: "14px 16px", fontSize: "13px", color: "#64748b" }}>
                    No matching clients found.
                  </div>
                ) : (
                  suggestedClients.map((c, idx) => (
                    <button
                      key={`${c.id || c.mobile || c.name}-${idx}`}
                      type="button"
                      onClick={() => handlePickClient(c)}
                      style={{
                        width: "100%",
                        textAlign: "left",
                        padding: "10px 14px",
                        border: "none",
                        borderBottom: "1px solid #f1f5f9",
                        background:
                          selectedClient && selectedClient.name === c.name && selectedClient.mobile === c.mobile
                            ? "#eff6ff"
                            : "#ffffff",
                        cursor: "pointer",
                        display: "flex",
                        justifyContent: "space-between",
                        alignItems: "center",
                        gap: "12px",
                      }}
                    >
                      <div>
                        <div style={{ fontWeight: 700, fontSize: "13.5px", color: "#0f172a" }}>
                          {c.name} {c.legalname ? <span style={{ color: "#475569", fontWeight: 500 }}>({c.legalname})</span> : null}
                        </div>
                        <div style={{ fontSize: "11.5px", color: "#64748b" }}>
                          {c.mobile || "No Mobile"} {c.email ? `• ${c.email}` : ""} {c.gstnumber ? `• GSTIN: ${c.gstnumber}` : ""}
                        </div>
                      </div>
                      <span
                        style={{
                          fontSize: "11px",
                          fontWeight: 700,
                          padding: "3px 9px",
                          borderRadius: "999px",
                          background: c.docCount > 0 ? "#dcfce7" : "#f1f5f9",
                          color: c.docCount > 0 ? "#166534" : "#64748b",
                          flexShrink: 0,
                        }}
                      >
                        {c.docCount} Doc(s)
                      </span>
                    </button>
                  ))
                )}
              </div>
            )}
          </div>

          {/* From Date */}
          <div>
            <label style={{ display: "block", fontSize: "12px", fontWeight: 700, color: "#334155", marginBottom: "6px" }}>
              <HiOutlineCalendarDays size={14} style={{ verticalAlign: "middle", marginRight: "4px" }} />
              From Date
            </label>
            <input
              type="date"
              value={fromDate}
              onChange={(e) => setFromDate(e.target.value)}
              style={{
                width: "100%",
                padding: "9.5px 12px",
                borderRadius: "10px",
                border: "1.5px solid #cbd5e1",
                fontSize: "13.5px",
              }}
            />
          </div>

          {/* To Date */}
          <div>
            <label style={{ display: "block", fontSize: "12px", fontWeight: 700, color: "#334155", marginBottom: "6px" }}>
              <HiOutlineCalendarDays size={14} style={{ verticalAlign: "middle", marginRight: "4px" }} />
              To Date
            </label>
            <input
              type="date"
              value={toDate}
              onChange={(e) => setToDate(e.target.value)}
              style={{
                width: "100%",
                padding: "9.5px 12px",
                borderRadius: "10px",
                border: "1.5px solid #cbd5e1",
                fontSize: "13.5px",
              }}
            />
          </div>

          {/* View Transaction Button */}
          <div style={{ display: "flex", gap: "8px" }}>
            <button
              type="button"
              className="btn-billing-action primary-save"
              onClick={handleViewTransactions}
              style={{
                flex: 1,
                justifyContent: "center",
                padding: "11px 16px",
                fontSize: "14px",
                fontWeight: 800,
              }}
            >
              <HiOutlineCheckCircle size={18} />
              View Transaction
            </button>
            {(fromDate || toDate) && (
              <button
                type="button"
                className="btn-billing-action"
                onClick={() => {
                  setFromDate("");
                  setToDate("");
                }}
                title="Clear date filter to show all dates"
                style={{ padding: "10px 12px" }}
              >
                All
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Report Display Area */}
      {!generatedReport ? (
        <div
          className="billing-editor-card"
          style={{ padding: "48px 24px", textAlign: "center", color: "#64748b" }}
        >
          <HiOutlineBanknotes size={44} color="#94a3b8" style={{ marginBottom: "10px" }} />
          <h3 style={{ margin: "0 0 6px 0", color: "#1e293b", fontSize: "18px" }}>
            Select a Client & Click &ldquo;View Transaction&rdquo;
          </h3>
          <p style={{ margin: 0, fontSize: "13.5px" }}>
            Choose any client from the suggestion dropdown and optionally filter by From Date and To Date to view, download, or share their complete transaction ledger.
          </p>
        </div>
      ) : (
        <div
          className="billing-editor-card"
          style={{ padding: "18px 20px", background: "#ffffff", border: "1.5px solid #cbd5e1" }}
        >
          {/* PDF / Print 4-Color Palette Selector Bar */}
          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              flexWrap: "wrap",
              gap: "10px",
              padding: "10px 14px",
              marginBottom: "14px",
              background: "#f8fafc",
              borderRadius: "10px",
              border: "1px solid #e2e8f0",
            }}
          >
            <span style={{ fontSize: "12.5px", fontWeight: 700, color: "#334155" }}>
              Select PDF / Print Color Palette:
            </span>
            <div style={{ display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
              {Object.values(TRANSACTION_REPORT_PALETTES).map((pal) => {
                const isSelected = selectedPalette === pal.id;
                return (
                  <button
                    key={pal.id}
                    type="button"
                    onClick={() => setSelectedPalette(pal.id)}
                    style={{
                      display: "inline-flex",
                      alignItems: "center",
                      gap: "7px",
                      padding: "6px 13px",
                      borderRadius: "999px",
                      border: isSelected ? `2px solid ${pal.accent}` : "1.5px solid #cbd5e1",
                      background: isSelected ? pal.softBg : "#ffffff",
                      color: isSelected ? pal.titleColor : "#334155",
                      fontWeight: isSelected ? 800 : 600,
                      fontSize: "12.5px",
                      cursor: "pointer",
                      boxShadow: isSelected ? "0 2px 8px rgba(15,23,42,0.08)" : "none",
                    }}
                  >
                    <span
                      style={{
                        width: "13px",
                        height: "13px",
                        borderRadius: "50%",
                        background: pal.swatch,
                        border: "1px solid rgba(0,0,0,0.2)",
                        display: "inline-block",
                      }}
                    />
                    {pal.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Office Details (Left) & Client Details (Right) */}
          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "flex-start",
              flexWrap: "wrap",
              gap: "14px",
              borderBottom: "1.5px solid #e2e8f0",
              paddingBottom: "12px",
              marginBottom: "12px",
              borderTop: `4px solid ${activeTheme.accent}`,
              paddingTop: "10px",
              borderRadius: "6px 6px 0 0",
            }}
          >
            <div style={{ flex: "1 1 260px" }}>
              <div style={{ display: "inline-flex", alignItems: "center", gap: "6px", fontSize: "10.5px", fontWeight: 800, color: "#64748b", textTransform: "uppercase", marginBottom: "3px" }}>
                <HiOutlineBuildingOffice2 size={13} /> Office Details
              </div>
              <h2 style={{ margin: 0, color: activeTheme.titleColor, fontSize: "19px", fontWeight: 900 }}>{firm.name}</h2>
              <p style={{ margin: "2px 0", fontSize: "11.5px", fontWeight: 600, color: "#334155" }}>{firm.subTitle}</p>
              <p style={{ margin: "1.5px 0", fontSize: "11px", color: "#475569" }}>
                {firm.address}, {firm.city}
              </p>
              <p style={{ margin: "1.5px 0", fontSize: "11px", color: "#475569" }}>
                Phone: <strong>{firm.phone}</strong> • Email: {firm.email}
              </p>
              <p style={{ margin: "1.5px 0", fontSize: "11px", color: "#475569" }}>
                GSTIN: <strong>{firm.gstin}</strong> • PAN: {firm.pan}
              </p>
            </div>

            <div
              style={{
                flex: "1 1 250px",
                textAlign: "right",
                background: "#f8fafc",
                border: "1px solid #e2e8f0",
                borderRadius: "8px",
                padding: "10px 14px",
              }}
            >
              <div style={{ display: "inline-flex", alignItems: "center", gap: "6px", fontSize: "10.5px", fontWeight: 800, color: "#64748b", textTransform: "uppercase", marginBottom: "3px" }}>
                <HiOutlineUser size={13} /> Client Details
              </div>
              <div style={{ fontSize: "14.5px", fontWeight: 900, color: "#0f172a" }}>
                {generatedReport.client.name}
              </div>
              {generatedReport.client.legalName && (
                <div style={{ fontSize: "11.5px", fontWeight: 700, color: activeTheme.titleColor }}>
                  {generatedReport.client.legalName}
                </div>
              )}
              <div style={{ fontSize: "11px", color: "#334155", marginTop: "2px" }}>
                Mobile: <strong>{generatedReport.client.mobile || "N/A"}</strong>
              </div>
              {generatedReport.client.email && (
                <div style={{ fontSize: "11px", color: "#475569" }}>Email: {generatedReport.client.email}</div>
              )}
              {generatedReport.client.gstin && (
                <div style={{ fontSize: "11px", color: "#475569" }}>GSTIN: <strong>{generatedReport.client.gstin}</strong></div>
              )}
              {generatedReport.client.address && (
                <div style={{ fontSize: "10.5px", color: "#64748b", marginTop: "2px" }}>{generatedReport.client.address}</div>
              )}
            </div>
          </div>

          {/* Center Title */}
          <div style={{ textAlign: "center", marginBottom: "10px" }}>
            <h2 style={{ margin: 0, fontSize: "16px", fontWeight: 900, letterSpacing: "0.5px", textTransform: "uppercase", color: activeTheme.titleColor }}>
              Transaction Report
            </h2>
            <p style={{ margin: "3px 0 0 0", fontSize: "11.5px", color: "#475569", fontWeight: 600 }}>
              Period: <strong>{generatedReport.fromDateLabel}</strong> to <strong>{generatedReport.toDateLabel}</strong>
              {generatedReport.openingBalanceBeforeRange > 0 && (
                <span style={{ marginLeft: "10px", color: "#b91c1c" }}>
                  (Prior Opening Due: ₹ {formatINR(generatedReport.openingBalanceBeforeRange)})
                </span>
              )}
            </p>
          </div>

          {generatedReport.dateGroups.length === 0 ? (
            <div style={{ padding: "32px", textAlign: "center", color: "#64748b", background: "#f8fafc", borderRadius: "10px" }}>
              No invoices or payment receipts were found for this client in the selected date range.
            </div>
          ) : (
            <>
              <div style={{ overflowX: "auto" }}>
                <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "11.5px", border: "1.5px solid #475569" }}>
                  <thead>
                    <tr>
                      <th style={{ backgroundColor: activeTheme.headerBg, color: activeTheme.headerText, border: `1px solid ${activeTheme.headerBorder}`, padding: "8px 6px", textAlign: "center", width: "6%", fontWeight: 800, fontSize: "11px" }}>S.No</th>
                      <th style={{ backgroundColor: activeTheme.headerBg, color: activeTheme.headerText, border: `1px solid ${activeTheme.headerBorder}`, padding: "8px 6px", textAlign: "center", width: "12%", fontWeight: 800, fontSize: "11px" }}>Date</th>
                      <th style={{ backgroundColor: activeTheme.headerBg, color: activeTheme.headerText, border: `1px solid ${activeTheme.headerBorder}`, padding: "8px 8px", textAlign: "left", width: "18%", fontWeight: 800, fontSize: "11px" }}>Receipt Type &amp; Number</th>
                      <th style={{ backgroundColor: activeTheme.headerBg, color: activeTheme.headerText, border: `1px solid ${activeTheme.headerBorder}`, padding: "8px 8px", textAlign: "left", width: "31%", fontWeight: 800, fontSize: "11px" }}>Particulars</th>
                      <th style={{ backgroundColor: activeTheme.headerBg, color: activeTheme.headerText, border: `1px solid ${activeTheme.headerBorder}`, padding: "8px 8px", textAlign: "right", width: "11%", fontWeight: 800, fontSize: "11px" }}>Net Amount (₹)</th>
                      <th style={{ backgroundColor: activeTheme.headerBg, color: activeTheme.headerText, border: `1px solid ${activeTheme.headerBorder}`, padding: "8px 8px", textAlign: "right", width: "11%", fontWeight: 800, fontSize: "11px" }}>Paid (₹)</th>
                      <th style={{ backgroundColor: activeTheme.headerBg, color: activeTheme.headerText, border: `1px solid ${activeTheme.headerBorder}`, padding: "8px 8px", textAlign: "right", width: "11%", fontWeight: 800, fontSize: "11px" }}>Remaining (₹)</th>
                    </tr>
                  </thead>
                  <tbody>
                    {generatedReport.dateGroups.map((group) => (
                      <FragmentGroup key={group.isoDate} group={group} theme={activeTheme} />
                    ))}
                  </tbody>
                </table>
              </div>

              {/* Final Closing Footer */}
              <div
                style={{
                  marginTop: "12px",
                  border: `2px solid ${activeTheme.accent}`,
                  borderRadius: "8px",
                  background: activeTheme.summaryBg,
                  padding: "11px 16px",
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  flexWrap: "wrap",
                  gap: "14px",
                }}
              >
                <div>
                  <div style={{ fontSize: "10.5px", textTransform: "uppercase", letterSpacing: "0.5px", color: activeTheme.titleColor, fontWeight: 800 }}>
                    Closing Balance Need to Pay ({generatedReport.fromDateLabel} to {generatedReport.toDateLabel})
                  </div>
                  <div
                    style={{
                      fontSize: "18px",
                      fontWeight: 900,
                      color: generatedReport.summary.closingBalanceNeedToPay > 0 ? "#b91c1c" : "#047857",
                    }}
                  >
                    ₹ {formatINR(generatedReport.summary.closingBalanceNeedToPay)}
                  </div>
                </div>

                <div style={{ display: "flex", gap: "22px", flexWrap: "wrap", textAlign: "right" }}>
                  <div>
                    <div style={{ fontSize: "10.5px", color: "#475569", fontWeight: 700 }}>Total Net Amount</div>
                    <div style={{ fontSize: "14.5px", fontWeight: 900, color: "#0f172a" }}>
                      ₹ {formatINR(generatedReport.summary.totalNetAmount)}
                    </div>
                  </div>
                  <div>
                    <div style={{ fontSize: "10.5px", color: "#047857", fontWeight: 700 }}>Total Paid</div>
                    <div style={{ fontSize: "14.5px", fontWeight: 900, color: "#047857" }}>
                      ₹ {formatINR(generatedReport.summary.totalPaidAmount)}
                    </div>
                  </div>
                  <div>
                    <div style={{ fontSize: "10.5px", color: "#b91c1c", fontWeight: 700 }}>Remaining Need to Pay</div>
                    <div
                      style={{
                        fontSize: "14.5px",
                        fontWeight: 900,
                        color: generatedReport.summary.closingBalanceNeedToPay > 0 ? "#b91c1c" : "#047857",
                      }}
                    >
                      ₹ {formatINR(generatedReport.summary.closingBalanceNeedToPay)}
                    </div>
                  </div>
                </div>
              </div>
            </>
          )}
        </div>
      )}

      {/* Full Report Modal Preview */}
      {isPreviewModalOpen && reportHtml && (
        <div
          onClick={() => setIsPreviewModalOpen(false)}
          style={{
            position: "fixed",
            inset: 0,
            background: "rgba(15, 23, 42, 0.72)",
            backdropFilter: "blur(4px)",
            zIndex: 9999,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            padding: "20px",
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              background: "#ffffff",
              borderRadius: "14px",
              width: "100%",
              maxWidth: "960px",
              maxHeight: "90vh",
              display: "flex",
              flexDirection: "column",
              overflow: "hidden",
              boxShadow: "0 25px 50px rgba(0,0,0,0.3)",
            }}
          >
            <div
              style={{
                padding: "14px 18px",
                borderBottom: "1px solid #e2e8f0",
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
              }}
            >
              <strong style={{ fontSize: "15px", color: "#0f172a" }}>
                Transaction Report Preview — {generatedReport?.client?.name}
              </strong>
              <button
                type="button"
                onClick={() => setIsPreviewModalOpen(false)}
                style={{ background: "transparent", border: "none", cursor: "pointer", color: "#64748b" }}
              >
                <HiOutlineXMark size={22} />
              </button>
            </div>
            <div style={{ padding: "18px", overflowY: "auto", background: "#f1f5f9" }}>
              <div dangerouslySetInnerHTML={{ __html: reportHtml }} />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function FragmentGroup({ group, theme }) {
  return (
    <>
      {group.entries.map((entry) =>
        entry.lines.map((line, idx) => (
          <tr key={`${entry.docNumber}-${entry.sno}-${idx}`}>
            {idx === 0 && (
              <>
                <td
                  rowSpan={entry.lines.length}
                  style={{
                    border: "1px solid #cbd5e1",
                    padding: "6px 5px",
                    textAlign: "center",
                    verticalAlign: "top",
                    fontWeight: 800,
                  }}
                >
                  {entry.sno}
                </td>
                <td
                  rowSpan={entry.lines.length}
                  style={{
                    border: "1px solid #cbd5e1",
                    padding: "6px 5px",
                    textAlign: "center",
                    verticalAlign: "top",
                    fontWeight: 600,
                  }}
                >
                  {entry.displayDate}
                </td>
                <td
                  rowSpan={entry.lines.length}
                  style={{
                    border: "1px solid #cbd5e1",
                    padding: "6px 7px",
                    textAlign: "left",
                    verticalAlign: "top",
                  }}
                >
                  <div style={{ fontWeight: 800, color: entry.receiptType === "Receipt" ? "#047857" : theme.titleColor }}>
                    {entry.receiptType}
                  </div>
                  <div style={{ fontSize: "11px", fontWeight: 700, color: "#334155" }}>{entry.docNumber}</div>
                </td>
              </>
            )}
            <td style={{ border: "1px solid #cbd5e1", padding: "6px 8px", fontWeight: 600, color: "#0f172a" }}>
              {line.description}
            </td>
            <td style={{ border: "1px solid #cbd5e1", padding: "6px 8px", textAlign: "right", fontWeight: 700 }}>
              {line.netAmount !== 0 ? formatINR(line.netAmount) : "0.00"}
            </td>
            <td style={{ border: "1px solid #cbd5e1", padding: "6px 8px", textAlign: "right", fontWeight: 700, color: "#047857" }}>
              {formatINR(line.paidAmount)}
            </td>
            <td
              style={{
                border: "1px solid #cbd5e1",
                padding: "6px 8px",
                textAlign: "right",
                fontWeight: 800,
                color: line.remainingAfterLine > 0 ? "#b91c1c" : "#15803d",
              }}
            >
              {formatINR(line.remainingAfterLine)}
            </td>
          </tr>
        ))
      )}

      {/* Per-Date Summary Row */}
      <tr style={{ background: theme.softBg, borderTop: "1.5px solid #64748b", borderBottom: "1.5px solid #475569" }}>
        <td colSpan={7} style={{ padding: "7px 10px" }}>
          <div style={{ display: "flex", justifyContent: "space-between", flexWrap: "wrap", gap: "12px", fontWeight: 800, fontSize: "11.5px" }}>
            <span style={{ color: theme.titleColor }}>Date Total ({group.displayDate}):</span>
            <span>
              Net Amount: <strong style={{ color: "#0f172a" }}>₹ {formatINR(group.dateNet)}</strong>
            </span>
            <span>
              Amount Received: <strong style={{ color: "#047857" }}>₹ {formatINR(group.datePaid)}</strong>
            </span>
            <span>
              Need to Pay: <strong style={{ color: group.closingNeedToPay > 0 ? "#b91c1c" : "#15803d" }}>₹ {formatINR(group.closingNeedToPay)}</strong>
            </span>
          </div>
        </td>
      </tr>
    </>
  );
}
