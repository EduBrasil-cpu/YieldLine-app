import React, { useState, useMemo } from "react";
import { FileText, Download, Printer } from "lucide-react";

const C = {
  panel: "#12352a",
  border: "#22503f",
  text: "#F2F7F4",
  muted: "#8FA79C",
  good: "#34D399",
  warn: "#E3B341",
};

const PERIODS = [
  { key: "30", label: "30 days", days: 30 },
  { key: "90", label: "90 days", days: 90 },
  { key: "365", label: "12 months", days: 365 },
  { key: "all", label: "All", days: null },
];

const METHOD_LABEL = { cash: "Cash", transfer: "Bank transfer", pos: "POS", mobile_money: "Mobile money", credit: "On credit", other: "Other", unknown: "Not stated" };

const naira = (n) => "₦" + Math.round(Number(n) || 0).toLocaleString();
const esc = (s) => String(s == null ? "" : s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

function buyerKey(r) {
  const digits = (r.counterparty_phone || "").replace(/\D/g, "");
  if (digits) return "p:" + digits.slice(-10);
  const name = (r.counterparty_name || "").trim().toLowerCase();
  return name ? "n:" + name : null;
}

function isoWeek(dateStr) {
  const d = new Date(dateStr + "T00:00:00");
  const day = (d.getDay() + 6) % 7;
  d.setDate(d.getDate() - day + 3);
  const firstThursday = new Date(d.getFullYear(), 0, 4);
  const week = 1 + Math.round(((d - firstThursday) / 86400000 - 3 + ((firstThursday.getDay() + 6) % 7)) / 7);
  return d.getFullYear() + "-W" + week;
}

function compute(records, days) {
  const cutoff = days ? new Date(Date.now() - days * 86400000).toISOString().split("T")[0] : null;
  const list = records.filter((r) => !cutoff || r.record_date >= cutoff);
  const sales = list.filter((r) => r.direction === "in");
  const buys = list.filter((r) => r.direction === "out");
  const salesTotal = sales.reduce((s, r) => s + Number(r.amount || 0), 0);
  const buysTotal = buys.reduce((s, r) => s + Number(r.amount || 0), 0);

  // Monthly sales (last 12 months present in the period)
  const monthMap = new Map();
  sales.forEach((r) => {
    const m = String(r.record_date).slice(0, 7);
    monthMap.set(m, (monthMap.get(m) || 0) + Number(r.amount || 0));
  });
  const months = Array.from(monthMap.entries()).sort((a, b) => a[0].localeCompare(b[0])).slice(-12);

  // Confirmation status of sales
  const confirmed = sales.filter((r) => r.verification_status === "confirmed" || r.verification_status === "verified");
  const pending = sales.filter((r) => (r.verification_status || "pending") === "pending");
  const disputed = sales.filter((r) => r.verification_status === "disputed");

  // Buyers (all sales) and repeat rate (confirmed sales only)
  const buyerMap = new Map();
  sales.forEach((r) => {
    const k = buyerKey(r);
    if (!k) return;
    const b = buyerMap.get(k) || { name: "", count: 0, total: 0, confirmedCount: 0 };
    b.count += 1;
    b.total += Number(r.amount || 0);
    if (r.verification_status === "confirmed" || r.verification_status === "verified") b.confirmedCount += 1;
    if (r.counterparty_name) b.name = r.counterparty_name;
    buyerMap.set(k, b);
  });
  const buyers = Array.from(buyerMap.values()).sort((a, b) => b.total - a.total);
  const confirmedWithBuyer = confirmed.filter((r) => buyerKey(r));
  const repeatSales = confirmedWithBuyer.filter((r) => (buyerMap.get(buyerKey(r)).confirmedCount || 0) >= 2).length;
  const repeatRate = confirmedWithBuyer.length ? Math.round((repeatSales / confirmedWithBuyer.length) * 100) : null;

  // Quantities
  const unitMap = new Map();
  sales.forEach((r) => {
    if (!r.quantity || !r.unit) return;
    const u = unitMap.get(r.unit) || { qty: 0, value: 0 };
    u.qty += Number(r.quantity);
    u.value += Number(r.amount || 0);
    unitMap.set(r.unit, u);
  });
  const units = Array.from(unitMap.entries()).map(([unit, v]) => ({ unit, qty: v.qty, avg: v.qty ? v.value / v.qty : 0 }));

  // Payment mix by value
  const payMap = new Map();
  sales.forEach((r) => {
    const k = r.payment_method || "unknown";
    payMap.set(k, (payMap.get(k) || 0) + Number(r.amount || 0));
  });
  const payments = Array.from(payMap.entries()).sort((a, b) => b[1] - a[1]).map(([k, v]) => ({ key: k, label: METHOD_LABEL[k] || k, share: salesTotal ? Math.round((v / salesTotal) * 100) : 0 }));

  // Consistency
  const dates = sales.map((r) => r.record_date).sort();
  const weeks = new Set(dates.map(isoWeek));
  let longestGap = 0;
  for (let i = 1; i < dates.length; i++) {
    const gap = Math.round((new Date(dates[i]) - new Date(dates[i - 1])) / 86400000);
    if (gap > longestGap) longestGap = gap;
  }

  return {
    salesCount: sales.length, buysCount: buys.length, salesTotal, buysTotal,
    avgSale: sales.length ? salesTotal / sales.length : 0,
    months, confirmed: confirmed.length, pending: pending.length, disputed: disputed.length,
    buyers, repeatRate, units, payments, activeWeeks: weeks.size, longestGap,
  };
}

function csvEscape(v) {
  const s = String(v == null ? "" : v);
  return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
}

function downloadFile(filename, text, type) {
  const blob = new Blob([text], { type });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

function buildReportHtml(name, periodLabel, s, score) {
  const bar = (v, max) => `<div style="background:#e6efe9;border-radius:4px;height:14px"><div style="background:#1c8f66;height:14px;border-radius:4px;width:${max ? Math.max(2, Math.round((v / max) * 100)) : 0}%"></div></div>`;
  const maxMonth = Math.max(0, ...s.months.map((m) => m[1]));
  return `<!doctype html><html><head><meta charset="utf-8"><title>Business report</title>
<style>
body{font-family:Arial,Helvetica,sans-serif;color:#10231b;margin:24px;max-width:760px}
h1{font-size:22px;margin:0 0 2px} h2{font-size:15px;margin:22px 0 8px;border-bottom:1px solid #cfe0d6;padding-bottom:4px}
.muted{color:#5b7066;font-size:12px} table{border-collapse:collapse;width:100%;font-size:13px}
td,th{padding:5px 6px;border-bottom:1px solid #e3ece6;text-align:left} .r{text-align:right}
.grid{display:flex;gap:10px;flex-wrap:wrap} .box{flex:1 1 150px;border:1px solid #cfe0d6;border-radius:8px;padding:10px}
.big{font-size:20px;font-weight:700}
</style></head><body>
<h1>Business report: ${esc(name || "Trader")}</h1>
<div class="muted">Period: ${esc(periodLabel)} | Made on ${new Date().toLocaleDateString()} | Yieldline by Grainbridge Technologies</div>
${score ? `<p><b>Yieldline Score:</b> ${esc(score)}</p>` : ""}
<h2>Summary</h2>
<div class="grid">
<div class="box"><div class="muted">Money in (sales)</div><div class="big">${naira(s.salesTotal)}</div><div class="muted">${s.salesCount} sales</div></div>
<div class="box"><div class="muted">Money out (purchases)</div><div class="big">${naira(s.buysTotal)}</div><div class="muted">${s.buysCount} purchases</div></div>
<div class="box"><div class="muted">Difference</div><div class="big">${naira(s.salesTotal - s.buysTotal)}</div><div class="muted">Money in minus money out. This is not profit.</div></div>
<div class="box"><div class="muted">Average sale</div><div class="big">${naira(s.avgSale)}</div></div>
</div>
<h2>Sales by month</h2>
${s.months.length ? `<table>${s.months.map((m) => `<tr><td style="width:80px">${esc(m[0])}</td><td>${bar(m[1], maxMonth)}</td><td class="r" style="width:110px">${naira(m[1])}</td></tr>`).join("")}</table>` : '<div class="muted">No sales in this period.</div>'}
<h2>How reliable are these sales</h2>
<table><tr><td>Confirmed by the buyer</td><td class="r">${s.confirmed}</td></tr><tr><td>Waiting for the buyer</td><td class="r">${s.pending}</td></tr><tr><td>Disputed by the buyer</td><td class="r">${s.disputed}</td></tr></table>
<h2>Top buyers</h2>
${s.buyers.length ? `<table><tr><th>Buyer</th><th class="r">Sales</th><th class="r">Total</th></tr>${s.buyers.slice(0, 5).map((b) => `<tr><td>${esc(b.name || "Buyer without a name")}</td><td class="r">${b.count}</td><td class="r">${naira(b.total)}</td></tr>`).join("")}</table>` : '<div class="muted">No buyer details recorded.</div>'}
<div class="muted">Repeat buyer share of confirmed sales: ${s.repeatRate === null ? "not enough data" : s.repeatRate + "%"}</div>
<h2>Quantities and prices</h2>
${s.units.length ? `<table><tr><th>Unit</th><th class="r">Quantity sold</th><th class="r">Average price per unit</th></tr>${s.units.map((u) => `<tr><td>${esc(u.unit)}</td><td class="r">${u.qty.toLocaleString()}</td><td class="r">${naira(u.avg)}</td></tr>`).join("")}</table>` : '<div class="muted">No quantities recorded.</div>'}
<h2>How buyers paid</h2>
${s.payments.length ? `<table>${s.payments.map((p) => `<tr><td>${esc(p.label)}</td><td class="r">${p.share}%</td></tr>`).join("")}</table>` : '<div class="muted">No sales in this period.</div>'}
<h2>Consistency</h2>
<table><tr><td>Weeks with at least one sale</td><td class="r">${s.activeWeeks}</td></tr><tr><td>Longest gap between sales</td><td class="r">${s.longestGap} days</td></tr></table>
<p class="muted" style="margin-top:24px">This report is made from records kept in Yieldline. Self reported records are marked as waiting until the buyer confirms them. It is not a credit decision.</p>
</body></html>`;
}

export default function BusinessReport({ records, profile, scoreText }) {
  const [period, setPeriod] = useState("90");
  const [note, setNote] = useState("");
  const p = PERIODS.find((x) => x.key === period);
  const s = useMemo(() => compute(records, p.days), [records, period]);

  const card = { background: C.panel, border: `1px solid ${C.border}`, borderRadius: 14, padding: "16px 18px", marginBottom: 18 };
  const body = { fontFamily: "'IBM Plex Sans', sans-serif", fontSize: 13, color: C.muted, lineHeight: 1.5 };
  const stat = { flex: "1 1 130px", border: `1px solid ${C.border}`, borderRadius: 10, padding: "10px 12px" };
  const btn = (primary) => ({
    display: "inline-flex", alignItems: "center", gap: 6, padding: "9px 14px", borderRadius: 8, cursor: "pointer",
    fontFamily: "'IBM Plex Sans', sans-serif", fontSize: 13, fontWeight: 700,
    border: `1px solid ${primary ? C.good : C.border}`, background: primary ? C.good : "transparent", color: primary ? "#0e271f" : C.text,
  });

  function printReport() {
    const html = buildReportHtml(profile && profile.name, p.label, s, scoreText);
    const w = window.open("", "_blank");
    if (!w) { setNote("Your browser blocked the report page. Allow pop ups for this site and try again."); return; }
    w.document.open();
    w.document.write(html);
    w.document.close();
    setTimeout(() => { try { w.focus(); w.print(); } catch (e) { /* user can print from the page */ } }, 500);
  }

  function downloadCsv() {
    const rows = [["Date", "Direction", "Type", "Label", "Amount", "Status", "Buyer or seller", "Phone", "Quantity", "Unit", "Price per unit", "Payment method"]];
    records.slice().sort((a, b) => String(a.record_date).localeCompare(String(b.record_date))).forEach((r) => {
      rows.push([r.record_date, r.direction === "in" ? "Money in" : "Money out", r.record_type, r.label, r.amount, r.verification_status || "pending", r.counterparty_name || "", r.counterparty_phone || "", r.quantity || "", r.unit || "", r.unit_price || "", r.payment_method || ""]);
    });
    const csv = rows.map((row) => row.map(csvEscape).join(",")).join("\n");
    downloadFile("my-yieldline-records-" + new Date().toISOString().split("T")[0] + ".csv", csv, "text/csv");
  }

  return (
    <div style={card}>
      <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 6 }}>
        <FileText size={20} color={C.good} />
        <span style={{ fontFamily: "'Space Grotesk', sans-serif", fontSize: 15, fontWeight: 700, color: C.text }}>My business report</span>
      </div>
      <div style={{ ...body, marginBottom: 12 }}>A one page summary of your sales, buyers and how often you trade. Choose a period.</div>

      <div style={{ display: "flex", gap: 6, marginBottom: 14, flexWrap: "wrap" }}>
        {PERIODS.map((x) => (
          <button key={x.key} onClick={() => setPeriod(x.key)} style={{
            padding: "6px 12px", borderRadius: 8, fontSize: 12.5, cursor: "pointer",
            border: `1px solid ${period === x.key ? C.good : C.border}`,
            background: period === x.key ? C.good : "transparent",
            color: period === x.key ? "#0e271f" : C.muted,
            fontFamily: "'IBM Plex Sans', sans-serif", fontWeight: 600,
          }}>{x.label}</button>
        ))}
      </div>

      <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 12 }}>
        <div style={stat}><div style={body}>Money in</div><div style={{ fontFamily: "'Space Grotesk', sans-serif", fontSize: 18, fontWeight: 700, color: C.good }}>{naira(s.salesTotal)}</div><div style={{ ...body, fontSize: 11.5 }}>{s.salesCount} sales</div></div>
        <div style={stat}><div style={body}>Money out</div><div style={{ fontFamily: "'Space Grotesk', sans-serif", fontSize: 18, fontWeight: 700, color: C.warn }}>{naira(s.buysTotal)}</div><div style={{ ...body, fontSize: 11.5 }}>{s.buysCount} purchases</div></div>
        <div style={stat}><div style={body}>Confirmed by buyers</div><div style={{ fontFamily: "'Space Grotesk', sans-serif", fontSize: 18, fontWeight: 700, color: C.text }}>{s.confirmed} of {s.salesCount}</div><div style={{ ...body, fontSize: 11.5 }}>{s.repeatRate === null ? "Repeat buyers: not enough data" : "Repeat buyers: " + s.repeatRate + "%"}</div></div>
        <div style={stat}><div style={body}>Active weeks</div><div style={{ fontFamily: "'Space Grotesk', sans-serif", fontSize: 18, fontWeight: 700, color: C.text }}>{s.activeWeeks}</div><div style={{ ...body, fontSize: 11.5 }}>Longest gap {s.longestGap} days</div></div>
      </div>

      <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
        <button onClick={printReport} style={btn(true)}><Printer size={15} /> Print or save as PDF</button>
        <button onClick={downloadCsv} style={btn(false)}><Download size={15} /> Download my records</button>
      </div>
      {note && <div style={{ ...body, color: C.warn, marginTop: 8 }}>{note}</div>}
    </div>
  );
}
