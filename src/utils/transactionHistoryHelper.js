import { escapeHtml } from "./billingPrintTemplate.js";

/**
 * Formats YYYY-MM-DD (or ISO string) to DD.MM.YYYY matching classic audit ledger style.
 */
export function formatLedgerDate(dateStr) {
  if (!dateStr) return "N/A";
  const raw = String(dateStr).trim();
  const isoMatch = raw.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (isoMatch) {
    return `${isoMatch[3]}.${isoMatch[2]}.${isoMatch[1]}`;
  }
  const d = new Date(raw);
  if (!isNaN(d.getTime())) {
    const dd = String(d.getDate()).padStart(2, "0");
    const mm = String(d.getMonth() + 1).padStart(2, "0");
    const yyyy = d.getFullYear();
    return `${dd}.${mm}.${yyyy}`;
  }
  return raw;
}

/**
 * Normalizes a date value to comparable YYYY-MM-DD string.
 */
export function normalizeIsoDate(dateStr, fallbackCreatedAt = null) {
  if (dateStr && String(dateStr).trim()) {
    const raw = String(dateStr).trim();
    const iso = raw.match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (iso) return `${iso[1]}-${iso[2]}-${iso[3]}`;
    const dmy = raw.match(/^(\d{2})[./-](\d{2})[./-](\d{4})$/);
    if (dmy) return `${dmy[3]}-${dmy[2]}-${dmy[1]}`;
    const parsed = new Date(raw);
    if (!isNaN(parsed.getTime())) {
      return parsed.toISOString().split("T")[0];
    }
  }
  if (fallbackCreatedAt) {
    const parsed = new Date(fallbackCreatedAt);
    if (!isNaN(parsed.getTime())) {
      return parsed.toISOString().split("T")[0];
    }
  }
  return "1970-01-01";
}

export function formatINR(num) {
  const n = Number(num) || 0;
  return n.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

function parseJsonSafe(raw, fallback) {
  if (raw === null || raw === undefined) return fallback;
  if (typeof raw !== "string") return raw;
  try {
    return JSON.parse(raw);
  } catch {
    return fallback;
  }
}

export function normalizeArchiveDoc(doc) {
  const items = parseJsonSafe(doc.itemsJson, doc.items || []);
  const paymentDetails = parseJsonSafe(doc.paymentDetailsJson, doc.paymentDetails || {});
  const intermediateRows = parseJsonSafe(doc.intermediateRowsJson, doc.intermediateRows || []);
  const customColumns = parseJsonSafe(doc.customColumnsJson, doc.customColumns || []);
  const netWorthAuditHistory = parseJsonSafe(doc.netWorthAuditHistoryJson, doc.netWorthAuditHistory || []);
  const firm = parseJsonSafe(doc.firmJson, doc.firm || null);

  const allocatedInvoiceNumber =
    doc.allocatedInvoiceNumber ||
    paymentDetails?.allocatedInvoiceNumber ||
    paymentDetails?.allocatedInvoiceDocNumber ||
    "";

  const receiptHistory = Array.isArray(doc.receiptHistory)
    ? doc.receiptHistory
    : Array.isArray(paymentDetails?.receiptHistory)
    ? paymentDetails.receiptHistory
    : [];

  return {
    ...doc,
    date: doc.docDate || doc.date || "",
    time: doc.docTime || doc.time || "",
    items: Array.isArray(items) ? items : [],
    paymentDetails: paymentDetails || {},
    intermediateRows: Array.isArray(intermediateRows) ? intermediateRows : [],
    customColumns: Array.isArray(customColumns) ? customColumns : [],
    netWorthAuditHistory: Array.isArray(netWorthAuditHistory) ? netWorthAuditHistory : [],
    firm,
    allocatedInvoiceNumber,
    receiptHistory,
    client: doc.client || {
      name: doc.clientName || "",
      contactPerson: doc.clientLegalName || doc.clientName || "",
      mobile: doc.clientMobile || "",
      email: doc.clientEmail || "",
      gstin: doc.clientGstin || "",
      pan: doc.clientPan || "",
      address: doc.clientAddress || "",
      state: doc.clientState || "Tamil Nadu",
      stateCode: doc.clientStateCode || "33",
    },
  };
}

export function docBelongsToClient(doc, targetClient) {
  if (!doc || !targetClient || doc.isArchived) return false;
  if (targetClient.id && doc.clientId && String(targetClient.id) === String(doc.clientId)) {
    return true;
  }
  const targetMob = (targetClient.mobile || "").replace(/\D/g, "");
  const docMob = (doc.clientMobile || doc.client?.mobile || "").replace(/\D/g, "");
  if (targetMob && docMob && targetMob.slice(-10) === docMob.slice(-10)) {
    return true;
  }
  const targetEmail = (targetClient.email || "").trim().toLowerCase();
  const docEmail = (doc.clientEmail || doc.client?.email || "").trim().toLowerCase();
  if (targetEmail && docEmail && targetEmail === docEmail) {
    return true;
  }
  const targetName = (targetClient.name || "").trim().toLowerCase();
  const docName = (doc.clientName || doc.client?.name || "").trim().toLowerCase();
  if (targetName && docName && targetName === docName) {
    return true;
  }
  return false;
}

function extractItemLines(inv) {
  const rawItems = Array.isArray(inv.items) && inv.items.length > 0
    ? inv.items
    : [{ description: inv.receiptTowards || "Professional Audit & Tax Advisory Services", rate: inv.totalAmount || 0, quantity: 1, gstPercent: 0 }];

  const lines = rawItems.map((it) => {
    const qty = Number(it.quantity) || 1;
    const baseRate = Number(it.rate);
    const gross = !isNaN(baseRate) && baseRate > 0 ? qty * baseRate : (Number(it.total) || 0);
    const disc = gross * ((Number(it.discountPercent) || 0) / 100);
    const taxable = Math.max(0, gross - disc);
    const gstRate = it.gstPercent !== undefined && it.gstPercent !== null ? Number(it.gstPercent) : 0;
    const computedLine = !isNaN(baseRate) && baseRate > 0 ? taxable * (1 + gstRate / 100) : (Number(it.total) || 0);
    return {
      description: (it.description || "Professional Services").trim(),
      amount: Math.max(0, Number(computedLine.toFixed(2))),
    };
  });

  // Include intermediate rows if present
  if (Array.isArray(inv.intermediateRows)) {
    inv.intermediateRows.forEach((r) => {
      const amt = Number(r.amount) || 0;
      if (amt !== 0) {
        lines.push({
          description: r.label || (r.type === "DEDUCT" ? "Concession / Deduction" : "Additional Charge"),
          amount: r.type === "DEDUCT" ? -amt : amt,
        });
      }
    });
  }

  const linesSum = lines.reduce((s, l) => s + l.amount, 0);
  const currentInvNet = Number(inv.currentInvoiceTotal) > 0
    ? Number(inv.currentInvoiceTotal)
    : Math.max(0, (Number(inv.totalAmount) || 0) - (Number(inv.totalOutstanding) || 0));

  // Keep item descriptions accurate to the invoice's actual current billed amount
  const targetNet = currentInvNet > 0 ? currentInvNet : linesSum;
  const diff = Number((targetNet - linesSum).toFixed(2));
  if (Math.abs(diff) >= 0.5 && lines.length > 0) {
    if (inv.declaredAdjustmentNote || Math.abs(Number(inv.declaredAdjustmentDiff) || 0) >= 0.5) {
      lines.push({
        description: inv.declaredAdjustmentNote
          ? `Adjustment (${inv.declaredAdjustmentNote})`
          : "Declared Payable Adjustment",
        amount: diff,
      });
    } else if (linesSum === 0) {
      lines[0].amount = targetNet;
    }
  }

  return lines;
}

/**
 * Four print/PDF color palettes selectable on the Transaction History page.
 */
export const TRANSACTION_REPORT_PALETTES = {
  yellow: {
    id: "yellow",
    label: "Yellow",
    swatch: "#eab308",
    accent: "#ca8a04",
    headerBg: "#facc15",
    headerBorder: "#eab308",
    headerText: "#111827",
    softBg: "#fefce8",
    summaryBg: "#fef9c3",
    border: "#fde047",
    titleColor: "#854d0e",
  },
  red: {
    id: "red",
    label: "Red",
    swatch: "#ef4444",
    accent: "#dc2626",
    headerBg: "#b91c1c",
    headerBorder: "#991b1b",
    headerText: "#ffffff",
    softBg: "#fef2f2",
    summaryBg: "#fee2e2",
    border: "#fecaca",
    titleColor: "#991b1b",
  },
  pink: {
    id: "pink",
    label: "Pink",
    swatch: "#ec4899",
    accent: "#db2777",
    headerBg: "#be185d",
    headerBorder: "#9d174d",
    headerText: "#ffffff",
    softBg: "#fdf2f8",
    summaryBg: "#fce7f3",
    border: "#fbcfe8",
    titleColor: "#9d174d",
  },
  violet: {
    id: "violet",
    label: "Violet",
    swatch: "#7c3aed",
    accent: "#7c3aed",
    headerBg: "#6d28d9",
    headerBorder: "#5b21b6",
    headerText: "#ffffff",
    softBg: "#f5f3ff",
    summaryBg: "#ede9fe",
    border: "#ddd6fe",
    titleColor: "#5b21b6",
  },
};

/**
 * Builds the chronological client Transaction Report matching the audit ledger layout:
 * - Deduplicates identical docNumber records
 * - Breaks down each invoice by description rows with Net Amount, Paid at that time, and Running Remaining
 * - Shows Receipts / cross-date payments on their payment date linked back to the invoice description
 * - Groups entries by transaction date with per-date subtotals (Net, Received, Need to Pay)
 * - Outputs closing summary for the selected date range
 */
export function buildClientTransactionReport({
  docs = [],
  client = {},
  fromDate = "",
  toDate = "",
}) {
  const clientDocs = docs.map(normalizeArchiveDoc).filter((d) => docBelongsToClient(d, client));

  // Deduplicate by type + docNumber so duplicate synced rows never double-count
  const dedupedMap = new Map();
  clientDocs.forEach((d) => {
    const key = `${(d.type || "INVOICE").toUpperCase()}:${(d.docNumber || d.id || "").trim()}`;
    const prev = dedupedMap.get(key);
    if (!prev || (d.id && (!prev.id || Number(d.id) > Number(prev.id)))) {
      dedupedMap.set(key, d);
    }
  });
  const normalized = Array.from(dedupedMap.values());

  const invoices = normalized.filter((d) => (d.type || "INVOICE").toUpperCase() === "INVOICE");
  const receipts = normalized.filter((d) => (d.type || "").toUpperCase() === "RECEIPT");

  const invoiceByDocNum = new Map();
  invoices.forEach((inv) => {
    if (inv.docNumber) invoiceByDocNum.set(inv.docNumber, inv);
  });

  // Track receipts linked to each invoice so invoice date shows only paid-at-invoice-time
  const linkedReceiptsByInv = new Map();
  const receiptAllocatedInvMap = new Map();

  receipts.forEach((rcp) => {
    let targetInvNo = rcp.allocatedInvoiceNumber || "";
    if (!targetInvNo && rcp.receiptTowards) {
      for (const invNum of invoiceByDocNum.keys()) {
        if (rcp.receiptTowards.includes(invNum)) {
          targetInvNo = invNum;
          break;
        }
      }
    }
    if (!targetInvNo) {
      for (const inv of invoices) {
        if (
          (Array.isArray(inv.receiptNumbers) && inv.receiptNumbers.includes(rcp.docNumber)) ||
          (Array.isArray(inv.receiptHistory) && inv.receiptHistory.some((h) => h.receiptNumber === rcp.docNumber))
        ) {
          targetInvNo = inv.docNumber;
          break;
        }
      }
    }
    if (targetInvNo) {
      receiptAllocatedInvMap.set(rcp.docNumber, targetInvNo);
      const list = linkedReceiptsByInv.get(targetInvNo) || [];
      list.push(rcp);
      linkedReceiptsByInv.set(targetInvNo, list);
    }
  });

  // Also synthesize virtual payment entries if an invoice recorded receiptHistory without a standalone RECEIPT doc
  const syntheticReceiptEvents = [];
  invoices.forEach((inv) => {
    if (Array.isArray(inv.receiptHistory)) {
      inv.receiptHistory.forEach((hist) => {
        const alreadyInReceipts = receipts.some((r) => r.docNumber === hist.receiptNumber);
        if (!alreadyInReceipts && Number(hist.amount) > 0) {
          const itemNames = extractItemLines(inv).map((l) => l.description).join(", ");
          syntheticReceiptEvents.push({
            isoDate: normalizeIsoDate(hist.date, inv.updatedAt || inv.createdAt),
            sortOrder: 2,
            createdAtMs: new Date(inv.updatedAt || inv.createdAt || 0).getTime(),
            receiptType: "Receipt",
            docNumber: hist.receiptNumber || `PAY-${inv.docNumber}`,
            linkedInvoiceNumber: inv.docNumber,
            lines: [
              {
                description: `${hist.receiptTowards || `Payment received for Invoice ${inv.docNumber}`}${itemNames ? ` (${itemNames})` : ""}`,
                netAmount: 0,
                paidAmount: Number(hist.amount) || 0,
              },
            ],
          });
          const list = linkedReceiptsByInv.get(inv.docNumber) || [];
          list.push({ paidAmount: Number(hist.amount) || 0 });
          linkedReceiptsByInv.set(inv.docNumber, list);
        }
      });
    }
  });

  const events = [];

  // 1. Invoice events
  invoices.forEach((inv) => {
    const isoDate = normalizeIsoDate(inv.date || inv.docDate, inv.createdAt);
    const linked = linkedReceiptsByInv.get(inv.docNumber) || [];
    const totalLinkedPaid = linked.reduce((s, r) => s + (Number(r.paidAmount) || 0), 0);
    const paidAtInvoiceTime = Math.max(0, (Number(inv.paidAmount) || 0) - totalLinkedPaid);

    const itemLines = extractItemLines(inv);
    let remainingToAllocate = paidAtInvoiceTime;
    const processedLines = itemLines.map((line) => {
      const lineNet = line.amount;
      let linePaid = 0;
      if (remainingToAllocate > 0 && lineNet > 0) {
        linePaid = Math.min(lineNet, remainingToAllocate);
        remainingToAllocate = Number((remainingToAllocate - linePaid).toFixed(2));
      }
      return {
        description: line.description,
        netAmount: lineNet,
        paidAmount: linePaid,
      };
    });

    // If extra same-day payment remained beyond items, apply to last item so totals match
    if (remainingToAllocate > 0 && processedLines.length > 0) {
      processedLines[processedLines.length - 1].paidAmount += remainingToAllocate;
    }

    events.push({
      isoDate,
      sortOrder: 1,
      createdAtMs: new Date(inv.createdAt || isoDate).getTime() || 0,
      receiptType: "Invoice",
      docNumber: inv.docNumber,
      linkedInvoiceNumber: null,
      lines: processedLines,
    });
  });

  // 2. Receipt events (cross-date or same-date settlements)
  receipts.forEach((rcp) => {
    const isoDate = normalizeIsoDate(rcp.date || rcp.docDate, rcp.createdAt);
    const linkedInvNo = receiptAllocatedInvMap.get(rcp.docNumber) || "";
    const linkedInv = linkedInvNo ? invoiceByDocNum.get(linkedInvNo) : null;
    const paidAmt = Number(rcp.paidAmount) || Number(rcp.totalAmount) || 0;

    let desc = rcp.receiptTowards || "Payment Received";
    if (linkedInv) {
      const linkedDateLabel = formatLedgerDate(normalizeIsoDate(linkedInv.date || linkedInv.docDate, linkedInv.createdAt));
      const invDescs = extractItemLines(linkedInv).map((l) => l.description).join(", ");
      desc = `Paid for Invoice ${linkedInv.docNumber} (dt. ${linkedDateLabel})${invDescs ? ` — ${invDescs}` : ""}`;
      if (rcp.paymentMode) desc += ` [${rcp.paymentMode}]`;
    } else if (rcp.items && rcp.items.length > 0 && rcp.items[0].description) {
      desc = `${rcp.items.map((i) => i.description).join(", ")}${rcp.paymentMode ? ` [${rcp.paymentMode}]` : ""}`;
    } else if (rcp.paymentMode) {
      desc = `${desc} [${rcp.paymentMode}]`;
    }

    events.push({
      isoDate,
      sortOrder: 2,
      createdAtMs: new Date(rcp.createdAt || isoDate).getTime() || 0,
      receiptType: "Receipt",
      docNumber: rcp.docNumber,
      linkedInvoiceNumber: linkedInvNo || null,
      lines: [
        {
          description: desc,
          netAmount: 0,
          paidAmount: paidAmt,
        },
      ],
    });
  });

  events.push(...syntheticReceiptEvents);

  // Chronological sort
  events.sort((a, b) => {
    if (a.isoDate !== b.isoDate) return a.isoDate.localeCompare(b.isoDate);
    if (a.sortOrder !== b.sortOrder) return a.sortOrder - b.sortOrder;
    return a.createdAtMs - b.createdAtMs;
  });

  // Filter by date range if specified
  const fromIso = fromDate ? normalizeIsoDate(fromDate) : "";
  const toIso = toDate ? normalizeIsoDate(toDate) : "";

  let openingNet = 0;
  let openingPaid = 0;
  const inRangeEvents = [];

  events.forEach((ev) => {
    const evNet = ev.lines.reduce((s, l) => s + l.netAmount, 0);
    const evPaid = ev.lines.reduce((s, l) => s + l.paidAmount, 0);

    if (fromIso && ev.isoDate < fromIso) {
      openingNet += evNet;
      openingPaid += evPaid;
      return;
    }
    if (toIso && ev.isoDate > toIso) {
      return;
    }
    inRangeEvents.push(ev);
  });

  const openingRemaining = Math.max(0, Number((openingNet - openingPaid).toFixed(2)));
  let runningRemaining = openingRemaining;
  let cumulativeReceivedInRange = 0;
  let totalNetInRange = 0;
  let totalPaidInRange = 0;

  // Group in-range events by date
  const dateMap = new Map();
  let serialCounter = 1;

  inRangeEvents.forEach((ev) => {
    if (!dateMap.has(ev.isoDate)) {
      dateMap.set(ev.isoDate, {
        isoDate: ev.isoDate,
        displayDate: formatLedgerDate(ev.isoDate),
        entries: [],
        dateNet: 0,
        datePaid: 0,
        cumulativeReceived: 0,
        closingNeedToPay: runningRemaining,
      });
    }
    const group = dateMap.get(ev.isoDate);

    const formattedLines = ev.lines.map((line) => {
      runningRemaining = Number((runningRemaining + line.netAmount - line.paidAmount).toFixed(2));
      group.dateNet = Number((group.dateNet + line.netAmount).toFixed(2));
      group.datePaid = Number((group.datePaid + line.paidAmount).toFixed(2));
      totalNetInRange = Number((totalNetInRange + line.netAmount).toFixed(2));
      totalPaidInRange = Number((totalPaidInRange + line.paidAmount).toFixed(2));
      cumulativeReceivedInRange = Number((cumulativeReceivedInRange + line.paidAmount).toFixed(2));
      return {
        description: line.description,
        netAmount: line.netAmount,
        paidAmount: line.paidAmount,
        remainingAfterLine: Math.max(0, runningRemaining),
      };
    });

    group.entries.push({
      sno: serialCounter++,
      displayDate: formatLedgerDate(ev.isoDate),
      receiptType: ev.receiptType,
      docNumber: ev.docNumber,
      linkedInvoiceNumber: ev.linkedInvoiceNumber,
      lines: formattedLines,
    });
    group.cumulativeReceived = cumulativeReceivedInRange;
    group.closingNeedToPay = Math.max(0, runningRemaining);
  });

  const dateGroups = Array.from(dateMap.values());
  const effectiveFromLabel = fromIso
    ? formatLedgerDate(fromIso)
    : dateGroups[0]?.displayDate || formatLedgerDate(new Date().toISOString().split("T")[0]);
  const effectiveToLabel = toIso
    ? formatLedgerDate(toIso)
    : dateGroups[dateGroups.length - 1]?.displayDate || effectiveFromLabel;

  return {
    client: {
      name: client.name || "Valued Client",
      legalName: client.legalname || client.legalName || client.contactPerson || "",
      mobile: client.mobile || "",
      email: client.email || "",
      gstin: client.gstnumber || client.gstin || "",
      address: client.location || client.address || "",
    },
    fromDateIso: fromIso,
    toDateIso: toIso,
    fromDateLabel: effectiveFromLabel,
    toDateLabel: effectiveToLabel,
    openingBalanceBeforeRange: openingRemaining,
    dateGroups,
    summary: {
      totalNetAmount: totalNetInRange,
      totalPaidAmount: totalPaidInRange,
      closingBalanceNeedToPay: Math.max(0, runningRemaining),
      totalTransactions: inRangeEvents.length,
    },
  };
}

/**
 * Generates XSS-safe compact A4 Printable / PDF HTML matching Invoice font sizes and selected color palette.
 */
export function buildTransactionHistoryPrintHtml(report, firmInfo = {}, paletteKey = "violet") {
  const theme = TRANSACTION_REPORT_PALETTES[paletteKey] || TRANSACTION_REPORT_PALETTES.violet;
  const firm = {
    name: "Sri Kathiravan & Co.",
    subTitle: "Tax, Audit & Financial Advisory Consultants",
    address: "No. 42, Commercial Complex, Gandhi Road",
    city: "Salem, Tamil Nadu - 636007",
    phone: "+91 88257 50992",
    email: "contact@srikathiravan.com",
    gstin: "33AAAAA0000A1Z5",
    pan: "AAAAA0000A",
    ...firmInfo,
  };

  const client = report?.client || {};
  const groups = report?.dateGroups || [];
  const summary = report?.summary || { totalNetAmount: 0, totalPaidAmount: 0, closingBalanceNeedToPay: 0 };

  return `
    <div class="txn-report-paper" style="border: 1px solid #cbd5e1; border-radius: 8px; padding: 14px 18px; background: #ffffff; font-family: 'Inter', -apple-system, BlinkMacSystemFont, sans-serif; color: #0f172a; box-sizing: border-box; width: 100%; position: relative;">
      <div style="position: absolute; top: 0; left: 0; right: 0; height: 4px; background: ${theme.accent}; border-radius: 8px 8px 0 0;"></div>

      <!-- Header: Office Left & Client Right (Invoice-matched sizing) -->
      <div style="display: flex; justify-content: space-between; align-items: flex-start; gap: 12px; border-bottom: 1.5px solid #e2e8f0; padding-bottom: 8px; margin-top: 3px; margin-bottom: 8px; break-inside: avoid;">
        <div style="flex: 1.2;">
          <h2 style="margin: 0; font-size: 18px; font-weight: 900; color: ${theme.titleColor}; letter-spacing: -0.2px;">${escapeHtml(firm.name)}</h2>
          <p style="margin: 2px 0 1px 0; font-size: 10.5px; font-weight: 700; color: #334155;">${escapeHtml(firm.subTitle)}</p>
          <p style="margin: 1px 0; font-size: 9.5px; color: #475569;">${escapeHtml(firm.address)}, ${escapeHtml(firm.city)}</p>
          <p style="margin: 1px 0; font-size: 9.5px; color: #475569;">Phone: <strong>${escapeHtml(firm.phone)}</strong> • Email: ${escapeHtml(firm.email)}</p>
          <p style="margin: 1px 0; font-size: 9.5px; color: #475569;">GSTIN: <strong>${escapeHtml(firm.gstin)}</strong> • PAN: ${escapeHtml(firm.pan)}</p>
        </div>

        <div style="flex: 1; text-align: right; background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 6px; padding: 7px 10px;">
          <div style="font-size: 8.5px; text-transform: uppercase; letter-spacing: 0.4px; color: #64748b; font-weight: 800; margin-bottom: 2px;">Client Details</div>
          <div style="font-size: 12.5px; font-weight: 900; color: #0f172a;">${escapeHtml(client.name)}</div>
          ${client.legalName ? `<div style="font-size: 10px; font-weight: 700; color: ${theme.titleColor}; margin-top: 1px;">${escapeHtml(client.legalName)}</div>` : ""}
          ${client.mobile ? `<div style="font-size: 9.5px; color: #334155; margin-top: 1.5px;">Mobile: <strong>${escapeHtml(client.mobile)}</strong></div>` : ""}
          ${client.email ? `<div style="font-size: 9.5px; color: #475569;">Email: ${escapeHtml(client.email)}</div>` : ""}
          ${client.gstin ? `<div style="font-size: 9px; color: #475569;">GSTIN: <strong>${escapeHtml(client.gstin)}</strong></div>` : ""}
          ${client.address ? `<div style="font-size: 9px; color: #64748b; margin-top: 1px;">${escapeHtml(client.address)}</div>` : ""}
        </div>
      </div>

      <!-- Report Title -->
      <div style="text-align: center; margin-bottom: 8px; break-inside: avoid;">
        <h1 style="margin: 0; font-size: 14.5px; font-weight: 900; letter-spacing: 0.5px; text-transform: uppercase; color: ${theme.titleColor};">
          Transaction Report
        </h1>
        <div style="font-size: 9.5px; color: #475569; font-weight: 600; margin-top: 2px;">
          Period: <strong>${escapeHtml(report.fromDateLabel)}</strong> to <strong>${escapeHtml(report.toDateLabel)}</strong>
          ${report.openingBalanceBeforeRange > 0 ? ` • Prior Opening Due: <strong style="color:#b91c1c;">₹ ${formatINR(report.openingBalanceBeforeRange)}</strong>` : ""}
        </div>
      </div>

      <!-- Ledger Table (Invoice-matched compact font sizing) -->
      <table style="width: 100%; table-layout: fixed; border-collapse: collapse; font-size: 9px !important; border: 1px solid #475569; word-break: break-word;">
        <thead>
          <tr>
            <th style="background: ${theme.headerBg} !important; color: ${theme.headerText} !important; border: 1px solid ${theme.headerBorder}; padding: 4.5px 4px; width: 6%; text-align: center; font-size: 8.5px; font-weight: 800;">S.No</th>
            <th style="background: ${theme.headerBg} !important; color: ${theme.headerText} !important; border: 1px solid ${theme.headerBorder}; padding: 4.5px 4px; width: 12%; text-align: center; font-size: 8.5px; font-weight: 800;">Date</th>
            <th style="background: ${theme.headerBg} !important; color: ${theme.headerText} !important; border: 1px solid ${theme.headerBorder}; padding: 4.5px 4px; width: 18%; text-align: left; font-size: 8.5px; font-weight: 800;">Receipt Type & No</th>
            <th style="background: ${theme.headerBg} !important; color: ${theme.headerText} !important; border: 1px solid ${theme.headerBorder}; padding: 4.5px 4px; width: 31%; text-align: left; font-size: 8.5px; font-weight: 800;">Particulars</th>
            <th style="background: ${theme.headerBg} !important; color: ${theme.headerText} !important; border: 1px solid ${theme.headerBorder}; padding: 4.5px 4px; width: 11%; text-align: right; font-size: 8.5px; font-weight: 800;">Net (₹)</th>
            <th style="background: ${theme.headerBg} !important; color: ${theme.headerText} !important; border: 1px solid ${theme.headerBorder}; padding: 4.5px 4px; width: 11%; text-align: right; font-size: 8.5px; font-weight: 800;">Paid (₹)</th>
            <th style="background: ${theme.headerBg} !important; color: ${theme.headerText} !important; border: 1px solid ${theme.headerBorder}; padding: 4.5px 4px; width: 11%; text-align: right; font-size: 8.5px; font-weight: 800;">Remaining (₹)</th>
          </tr>
        </thead>
        <tbody>
          ${groups.map((group) => {
            const entriesHtml = group.entries.map((entry) => {
              const rowSpan = entry.lines.length;
              return entry.lines.map((line, idx) => `
                <tr style="break-inside: avoid; page-break-inside: avoid;">
                  ${idx === 0 ? `
                    <td rowspan="${rowSpan}" style="border: 1px solid #cbd5e1; padding: 4px; text-align: center; vertical-align: top; font-weight: 800; font-size: 9px;">${entry.sno}</td>
                    <td rowspan="${rowSpan}" style="border: 1px solid #cbd5e1; padding: 4px; text-align: center; vertical-align: top; font-weight: 600; font-size: 9px;">${escapeHtml(entry.displayDate)}</td>
                    <td rowspan="${rowSpan}" style="border: 1px solid #cbd5e1; padding: 4px 5px; text-align: left; vertical-align: top; font-size: 9px;">
                      <div style="font-weight: 800; color: ${entry.receiptType === "Receipt" ? "#047857" : theme.titleColor};">${escapeHtml(entry.receiptType)}</div>
                      <div style="font-size: 8.5px; font-weight: 700; color: #334155;">${escapeHtml(entry.docNumber)}</div>
                    </td>
                  ` : ""}
                  <td style="border: 1px solid #cbd5e1; padding: 4px 5px; text-align: left; color: #0f172a; font-weight: 600; font-size: 9px;">${escapeHtml(line.description)}</td>
                  <td style="border: 1px solid #cbd5e1; padding: 4px 5px; text-align: right; font-weight: 700; font-size: 9px;">${line.netAmount !== 0 ? formatINR(line.netAmount) : "0.00"}</td>
                  <td style="border: 1px solid #cbd5e1; padding: 4px 5px; text-align: right; font-weight: 700; color: #047857; font-size: 9px;">${formatINR(line.paidAmount)}</td>
                  <td style="border: 1px solid #cbd5e1; padding: 4px 5px; text-align: right; font-weight: 800; color: ${line.remainingAfterLine > 0 ? "#b91c1c" : "#15803d"}; font-size: 9px;">${formatINR(line.remainingAfterLine)}</td>
                </tr>
              `).join("");
            }).join("");

            const dateSummaryHtml = `
              <tr style="background: ${theme.softBg}; font-weight: 800; border-top: 1px solid #64748b; border-bottom: 1.5px solid #475569; break-inside: avoid;">
                <td colspan="7" style="padding: 4.5px 8px;">
                  <div style="display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 10px; font-size: 9px;">
                    <span style="color: ${theme.titleColor};">Date Summary (${escapeHtml(group.displayDate)}):</span>
                    <span>Net Amount: <strong style="color:#0f172a;">₹ ${formatINR(group.dateNet)}</strong></span>
                    <span>Amount Received (Date): <strong style="color:#047857;">₹ ${formatINR(group.datePaid)}</strong></span>
                    <span>Need to Pay: <strong style="color:${group.closingNeedToPay > 0 ? "#b91c1c" : "#15803d"};">₹ ${formatINR(group.closingNeedToPay)}</strong></span>
                  </div>
                </td>
              </tr>
            `;

            return entriesHtml + dateSummaryHtml;
          }).join("")}
        </tbody>
      </table>

      <!-- Closing Summary Footer (Compact Invoice Style) -->
      <div style="margin-top: 8px; border: 1.5px solid ${theme.accent}; border-radius: 6px; background: ${theme.summaryBg}; padding: 8px 12px; display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 12px; break-inside: avoid;">
        <div>
          <div style="font-size: 8.5px; text-transform: uppercase; letter-spacing: 0.4px; color: ${theme.titleColor}; font-weight: 800;">
            Closing Balance Need to Pay (${escapeHtml(report.fromDateLabel)} to ${escapeHtml(report.toDateLabel)})
          </div>
          <div style="font-size: 14px; font-weight: 900; color: ${summary.closingBalanceNeedToPay > 0 ? "#b91c1c" : "#047857"}; margin-top: 1px;">
            ₹ ${formatINR(summary.closingBalanceNeedToPay)}
          </div>
        </div>

        <div style="display: flex; gap: 18px; flex-wrap: wrap; text-align: right;">
          <div>
            <div style="font-size: 8.5px; color: #475569; font-weight: 700;">Total Net Amount</div>
            <div style="font-size: 11.5px; font-weight: 900; color: #0f172a;">₹ ${formatINR(summary.totalNetAmount)}</div>
          </div>
          <div>
            <div style="font-size: 8.5px; color: #047857; font-weight: 700;">Total Amount Paid</div>
            <div style="font-size: 11.5px; font-weight: 900; color: #047857;">₹ ${formatINR(summary.totalPaidAmount)}</div>
          </div>
          <div>
            <div style="font-size: 8.5px; color: #b91c1c; font-weight: 700;">Remaining Need to Pay</div>
            <div style="font-size: 11.5px; font-weight: 900; color: ${summary.closingBalanceNeedToPay > 0 ? "#b91c1c" : "#047857"};">₹ ${formatINR(summary.closingBalanceNeedToPay)}</div>
          </div>
        </div>
      </div>

      <div style="margin-top: 8px; display: flex; justify-content: space-between; font-size: 8.5px; color: #64748b; break-inside: avoid;">
        <span>Computer generated official client transaction ledger statement • ${escapeHtml(firm.name)}</span>
        <strong>Authorized Signatory</strong>
      </div>
    </div>
  `;
}
