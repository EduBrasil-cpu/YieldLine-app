import React, { useEffect, useMemo, useState } from "react";
import { ShieldCheck, LogOut, Download, Printer, X, Search, AlertTriangle } from "lucide-react";
import { supabase } from "./supabaseClient";
import { LoanRequestsSection, CriteriaCard } from "./LenderRequests";
import LenderMarket from "./LenderMarket";
import MarketPrices from "./MarketPrices";

// Lender dashboard, opened at /lender. Lenders sign in with an email and
// password created for them by Yieldline. Everything they see comes from
// database functions that check consent, so a lender only ever sees traders
// who said yes, and every view is written to the audit log.

const C = {
  bg: "#0e271f",
  panel: "#12352a",
  border: "#22503f",
  text: "#F2F7F4",
  muted: "#8FA79C",
  good: "#34D399",
  warn: "#E3B341",
  bad: "#E36658",
};

const font = "'IBM Plex Sans', sans-serif";
const head = "'Space Grotesk', sans-serif";

function naira(n) { return `₦${Number(n || 0).toLocaleString()}`; }

function confColor(level) {
  if (level === "high") return C.good;
  if (level === "medium") return C.warn;
  return C.muted;
}

function csvEscape(v) {
  const s = v === null || v === undefined ? "" : String(v);
  return `"${s.replace(/"/g, '""')}"`;
}

function buildCsv(rep) {
  const rows = [];
  rows.push(["Yieldline borrower report"]);
  rows.push(["Generated", rep.generated_at]);
  rows.push(["Name", rep.trader.name]);
  rows.push(["Phone", rep.trader.phone]);
  rows.push(["State", rep.trader.state]);
  rows.push(["Score", rep.score.value === null ? "Not enough data" : rep.score.value]);
  rows.push(["Confidence", rep.score.confidence]);
  rows.push(["Model version", rep.score.model_version]);
  rows.push(["Explanation", rep.score.narrative]);
  rows.push(["Trust flags", (rep.flags || []).length ? rep.flags.join("; ") : "None"]);
  const comps = (rep.score && rep.score.breakdown && rep.score.breakdown.components) || [];
  if (comps.length) {
    rows.push([]);
    rows.push(["Score breakdown"]);
    rows.push(["Component", "Points", "Maximum", "Detail"]);
    comps.forEach(c => rows.push([c.label, c.points, c.max, c.detail]));
  }
  if ((rep.references || []).length) {
    rows.push([]);
    rows.push(["Trade references"]);
    rows.push(["Name", "Status", "Trades per month"]);
    rep.references.forEach(r => rows.push([r.name, r.status, r.frequency_per_month]));
  }
  if ((rep.loans || []).length) {
    rows.push([]);
    rows.push(["Loan history"]);
    rows.push(["Disbursed", "Purpose", "Principal", "Total repayable", "Status", "Installments paid", "Total paid"]);
    rep.loans.forEach(l => {
      const inst = l.installments || [];
      const paid = inst.filter(i => Number(i.amount_paid) >= Number(i.amount_due) && Number(i.amount_due) > 0).length;
      const totalPaid = inst.reduce((s, i) => s + Number(i.amount_paid || 0), 0);
      rows.push([l.disbursed_on, l.purpose, l.principal, l.total_repayable, l.status, `${paid} of ${inst.length}`, totalPaid]);
    });
  }
  if ((rep.batches || []).length) {
    rows.push([]);
    rows.push(["Batches (self reported, not scored)"]);
    rows.push(["Name", "Commodity", "Status", "Start date", "Quantity", "Unit", "Loss rate %", "Costs", "Revenue", "Margin"]);
    rep.batches.forEach(b => rows.push([b.name, b.commodity, b.status, b.start_date, b.current_quantity, b.unit, b.loss_rate_pct, b.costs, b.revenue, b.margin]));
  }
  rows.push([]);
  rows.push(["Reference", "Date", "Description", "Type", "Direction", "Amount", "Status", "Other party"]);
  (rep.trades || []).forEach(t => rows.push([t.reference_code, t.record_date, t.label, t.record_type, t.direction, t.amount, t.status, t.counterparty_name]));
  return rows.map(r => r.map(csvEscape).join(",")).join("\n");
}

function buildPortfolioCsv(list) {
  const rows = [["Yieldline portfolio export"], ["Generated", new Date().toISOString()], []];
  rows.push(["Trader", "State", "Score", "Confidence", "Confirmed sales", "Confirmed volume", "Last activity", "Main commodity", "Flags"]);
  list.forEach(r => rows.push([r.name, r.state, r.score === null || r.score === undefined ? "No score" : r.score, r.score_confidence, r.trusted_sales, r.trusted_volume, r.last_activity, r.primary_vertical, (r.flags || []).join("; ")]));
  return rows.map(r => r.map(csvEscape).join(",")).join("\n");
}

function download(filename, text) {
  const blob = new Blob([text], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url; a.download = filename; document.body.appendChild(a); a.click(); a.remove();
  URL.revokeObjectURL(url);
}

function Card({ children, style }) {
  return <div style={{ background: C.panel, border: `1px solid ${C.border}`, borderRadius: 14, padding: "16px 18px", ...style }}>{children}</div>;
}

function Stat({ label, value }) {
  return (
    <Card style={{ flex: "1 1 150px" }}>
      <div style={{ fontFamily: head, fontSize: 24, fontWeight: 700, color: C.text }}>{value}</div>
      <div style={{ fontFamily: font, fontSize: 12.5, color: C.muted, marginTop: 4 }}>{label}</div>
    </Card>
  );
}

function SignIn({ onDone }) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const input = { width: "100%", padding: "13px 14px", borderRadius: 10, border: `1px solid ${C.border}`, background: C.bg, color: C.text, fontFamily: font, fontSize: 15, marginBottom: 12 };

  async function submit(e) {
    e.preventDefault();
    setBusy(true); setError("");
    const { error: err } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
    setBusy(false);
    if (err) { setError("Wrong email or password."); return; }
    onDone();
  }

  return (
    <div style={{ maxWidth: 400, margin: "60px auto", padding: 20 }}>
      <div style={{ display: "flex", alignItems: "center", gap: 8, justifyContent: "center", marginBottom: 20 }}>
        <ShieldCheck size={26} color={C.good} />
        <span style={{ fontFamily: head, fontSize: 22, fontWeight: 700, color: C.text }}>Yieldline for lenders</span>
      </div>
      <Card>
        <form onSubmit={submit}>
          <input type="email" value={email} onChange={e => setEmail(e.target.value)} placeholder="Work email" style={input} />
          <input type="password" value={password} onChange={e => setPassword(e.target.value)} placeholder="Password" style={input} />
          {error && <div style={{ color: C.bad, fontFamily: font, fontSize: 13, marginBottom: 10 }}>{error}</div>}
          <button type="submit" disabled={busy} style={{ width: "100%", padding: 14, borderRadius: 12, border: "none", background: busy ? C.border : C.good, color: "#0e271f", fontFamily: head, fontSize: 15, fontWeight: 700, cursor: "pointer" }}>
            {busy ? "..." : "Sign in"}
          </button>
        </form>
      </Card>
      <div style={{ fontFamily: font, fontSize: 12, color: C.muted, textAlign: "center", marginTop: 14 }}>
        Lender accounts are created by Yieldline. Contact us to get access.
      </div>
    </div>
  );
}

const inp = { width: "100%", padding: "9px 10px", borderRadius: 8, border: `1px solid ${C.border}`, background: C.bg, color: C.text, fontFamily: font, fontSize: 14 };

function LoansSection({ traderId, rep, reload }) {
  const [showNew, setShowNew] = useState(false);
  const [principal, setPrincipal] = useState("");
  const [total, setTotal] = useState("");
  const [disbursed, setDisbursed] = useState("");
  const [purpose, setPurpose] = useState("");
  const [count, setCount] = useState("3");
  const [firstDue, setFirstDue] = useState("");
  const [gap, setGap] = useState("30");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const [payFor, setPayFor] = useState(null);
  const [payAmt, setPayAmt] = useState("");
  const [payDate, setPayDate] = useState("");

  const loans = rep.loans_with_you || [];
  const h = rep.repayment_history_all_lenders || {};

  async function createLoan(e) {
    e.preventDefault(); setErr("");
    const p = Number(principal), t = Number(total), n = parseInt(count, 10), g = parseInt(gap, 10);
    if (!p || !t || !n || !disbursed || !firstDue) { setErr("Fill every field."); return; }
    // Equal installments; the last one absorbs any rounding.
    const each = Math.floor((t / n) * 100) / 100;
    const list = [];
    for (let i = 0; i < n; i++) {
      const d = new Date(firstDue); d.setDate(d.getDate() + i * g);
      const amount = i === n - 1 ? Math.round((t - each * (n - 1)) * 100) / 100 : each;
      list.push({ due_date: d.toISOString().slice(0, 10), amount });
    }
    setBusy(true);
    const { data, error } = await supabase.rpc("lender_record_loan", {
      p_profile_id: traderId, p_principal: p, p_total: t, p_disbursed_on: disbursed, p_purpose: purpose, p_installments: list,
    });
    setBusy(false);
    if (error || !data?.ok) { setErr(error?.message || "Could not record the loan."); return; }
    setShowNew(false); setPrincipal(""); setTotal(""); setPurpose("");
    reload();
  }

  async function pay(e) {
    e.preventDefault(); setErr("");
    setBusy(true);
    const { data, error } = await supabase.rpc("lender_record_repayment", { p_loan_id: payFor, p_amount: Number(payAmt), p_paid_on: payDate });
    setBusy(false);
    if (error || !data?.ok) { setErr(error?.message || "Could not record the payment."); return; }
    setPayFor(null); setPayAmt(""); setPayDate("");
    reload();
  }

  async function setStatus(id, status) {
    setErr("");
    const { data, error } = await supabase.rpc("lender_set_loan_status", { p_loan_id: id, p_status: status });
    if (error || !data?.ok) { setErr(error?.message || "Could not update the loan."); return; }
    reload();
  }

  return (
    <Card style={{ marginTop: 14 }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 8 }}>
        <div style={{ fontFamily: head, fontSize: 15, fontWeight: 700, color: C.text }}>Loans and repayments</div>
        <button className="no-print" onClick={() => setShowNew(!showNew)} style={tb}>{showNew ? "Cancel" : "Record a loan"}</button>
      </div>
      <div style={{ fontFamily: font, fontSize: 12, color: C.muted, marginBottom: 8 }}>
        All lenders: {h.loans || 0} loans, {h.repaid || 0} repaid, {h.defaulted || 0} defaulted, {h.paid_on_time || 0} of {h.installments_due || 0} due installments paid on time.
        Yieldline does not move loan money. Pay and collect outside, then record it here.
      </div>
      {err && <div style={{ color: C.bad, fontFamily: font, fontSize: 13, marginBottom: 8 }}>{err}</div>}

      {showNew && (
        <form onSubmit={createLoan} className="no-print" style={{ border: `1px solid ${C.border}`, borderRadius: 10, padding: 12, marginBottom: 12 }}>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))", gap: 10 }}>
            <label style={{ fontFamily: font, fontSize: 12, color: C.muted }}>Amount lent (₦)<input style={inp} type="number" value={principal} onChange={e => setPrincipal(e.target.value)} /></label>
            <label style={{ fontFamily: font, fontSize: 12, color: C.muted }}>Total to repay (₦)<input style={inp} type="number" value={total} onChange={e => setTotal(e.target.value)} /></label>
            <label style={{ fontFamily: font, fontSize: 12, color: C.muted }}>Date paid out<input style={inp} type="date" value={disbursed} onChange={e => setDisbursed(e.target.value)} /></label>
            <label style={{ fontFamily: font, fontSize: 12, color: C.muted }}>Number of installments<input style={inp} type="number" min="1" max="60" value={count} onChange={e => setCount(e.target.value)} /></label>
            <label style={{ fontFamily: font, fontSize: 12, color: C.muted }}>First due date<input style={inp} type="date" value={firstDue} onChange={e => setFirstDue(e.target.value)} /></label>
            <label style={{ fontFamily: font, fontSize: 12, color: C.muted }}>Days between installments<input style={inp} type="number" min="1" value={gap} onChange={e => setGap(e.target.value)} /></label>
          </div>
          <label style={{ fontFamily: font, fontSize: 12, color: C.muted, display: "block", marginTop: 10 }}>Purpose<input style={inp} value={purpose} onChange={e => setPurpose(e.target.value)} placeholder="e.g. maize stock, feed" /></label>
          <button type="submit" disabled={busy} style={{ ...tb, background: C.good, color: "#0e271f", borderColor: C.good, marginTop: 12 }}>{busy ? "Saving..." : "Save loan"}</button>
        </form>
      )}

      {loans.length === 0 && <div style={{ fontFamily: font, fontSize: 13, color: C.muted }}>No loans recorded with you yet.</div>}
      {loans.map(l => {
        const paid = (l.installments || []).reduce((s, i) => s + Number(i.amount_paid), 0);
        return (
          <div key={l.id} style={{ borderTop: `1px solid ${C.border}`, padding: "10px 0" }}>
            <div style={{ display: "flex", justifyContent: "space-between", flexWrap: "wrap", gap: 8, fontFamily: font, fontSize: 13, color: C.text }}>
              <span><b>{naira(l.principal)}</b> on {l.disbursed_on}{l.purpose ? `, ${l.purpose}` : ""}</span>
              <span style={{ color: l.status === "defaulted" ? C.bad : l.status === "repaid" ? C.good : C.warn, fontWeight: 700 }}>{l.status}</span>
            </div>
            <div style={{ fontFamily: font, fontSize: 12, color: C.muted, margin: "4px 0" }}>
              Repaid {naira(paid)} of {naira(l.total_repayable)}
            </div>
            <div style={{ fontFamily: font, fontSize: 12, color: C.muted }}>
              {(l.installments || []).map((i, k) => {
                const done = Number(i.amount_paid) >= Number(i.amount_due);
                const late = !done && i.due_date < new Date().toISOString().slice(0, 10);
                return <span key={k} style={{ marginRight: 10, color: done ? C.good : late ? C.bad : C.muted }}>{i.due_date}: {naira(i.amount_due)}{done ? " paid" : late ? " overdue" : ""}</span>;
              })}
            </div>
            {l.status !== "repaid" && (
              <div className="no-print" style={{ display: "flex", gap: 8, marginTop: 8, flexWrap: "wrap" }}>
                <button onClick={() => { setPayFor(payFor === l.id ? null : l.id); setErr(""); }} style={tb}>Record a payment</button>
                {l.status === "active"
                  ? <button onClick={() => setStatus(l.id, "defaulted")} style={tb}>Mark as defaulted</button>
                  : <button onClick={() => setStatus(l.id, "active")} style={tb}>Mark as active</button>}
              </div>
            )}
            {payFor === l.id && (
              <form onSubmit={pay} className="no-print" style={{ display: "flex", gap: 8, marginTop: 8, flexWrap: "wrap" }}>
                <input style={{ ...inp, width: 150 }} type="number" placeholder="Amount ₦" value={payAmt} onChange={e => setPayAmt(e.target.value)} />
                <input style={{ ...inp, width: 160 }} type="date" value={payDate} onChange={e => setPayDate(e.target.value)} />
                <button type="submit" disabled={busy} style={{ ...tb, background: C.good, color: "#0e271f", borderColor: C.good }}>Save</button>
              </form>
            )}
          </div>
        );
      })}
    </Card>
  );
}

function BatchesSection({ batches }) {
  const list = batches || [];
  return (
    <Card style={{ marginTop: 14 }}>
      <div style={{ fontFamily: head, fontSize: 15, fontWeight: 700, color: C.text, marginBottom: 4 }}>Stock and harvest batches</div>
      <div style={{ fontFamily: font, fontSize: 12, color: C.muted, marginBottom: 8 }}>
        Self reported by the trader. These numbers do not count toward the score.
      </div>
      {list.length === 0 && <div style={{ fontFamily: font, fontSize: 13, color: C.muted }}>No batches recorded.</div>}
      {list.map(b => (
        <div key={b.id} style={{ borderTop: `1px solid ${C.border}`, padding: "8px 0", fontFamily: font, fontSize: 13, color: C.text }}>
          <b>{b.name}</b> ({b.commodity}, {b.status}) started {b.start_date}
          <div style={{ fontSize: 12, color: C.muted, marginTop: 3 }}>
            Now {Number(b.current_quantity)} {b.unit} | Lost {Number(b.lost)}{b.loss_rate_pct !== null ? ` (${b.loss_rate_pct}%)` : ""} | Sold {Number(b.sold)} | Costs {naira(b.costs)} | Revenue {naira(b.revenue)} | Margin {naira(b.margin)}
          </div>
        </div>
      ))}
    </Card>
  );
}

function ApiKeysCard() {
  const [keys, setKeys] = useState([]);
  const [fresh, setFresh] = useState("");
  const [label, setLabel] = useState("");
  const [err, setErr] = useState("");

  async function load() {
    const { data } = await supabase.rpc("lender_list_api_keys");
    setKeys(data || []);
  }
  useEffect(() => { load(); }, []);

  async function create() {
    setErr(""); setFresh("");
    const { data, error } = await supabase.rpc("lender_create_api_key", { p_label: label });
    if (error) { setErr(error.message); return; }
    setFresh(data.key); setLabel(""); load();
  }
  async function revoke(id) {
    await supabase.rpc("lender_revoke_api_key", { p_key_id: id });
    load();
  }

  return (
    <Card style={{ marginTop: 16 }}>
      <div style={{ fontFamily: head, fontSize: 15, fontWeight: 700, color: C.text, marginBottom: 4 }}>API keys</div>
      <div style={{ fontFamily: font, fontSize: 12, color: C.muted, marginBottom: 10 }}>
        Connect your own system. Send the key as Authorization: Bearer plus the key. Endpoints are listed in API_DOCS.md.
      </div>
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 10 }}>
        <input style={{ ...inp, flex: "1 1 180px", width: "auto" }} placeholder="Key name, e.g. Core banking" value={label} onChange={e => setLabel(e.target.value)} />
        <button onClick={create} style={{ ...tb, background: C.good, color: "#0e271f", borderColor: C.good }}>Create key</button>
      </div>
      {err && <div style={{ color: C.bad, fontFamily: font, fontSize: 13 }}>{err}</div>}
      {fresh && (
        <div style={{ border: `1px solid ${C.warn}`, borderRadius: 8, padding: 10, marginBottom: 10, fontFamily: font, fontSize: 12.5, color: C.text, wordBreak: "break-all" }}>
          Copy this key now. It will not be shown again.<br /><b>{fresh}</b>
        </div>
      )}
      {keys.map(k => (
        <div key={k.id} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "6px 0", borderTop: `1px solid ${C.border}`, fontFamily: font, fontSize: 13, color: k.revoked ? C.muted : C.text }}>
          <span>{k.prefix}... {k.label || ""} {k.revoked ? "(revoked)" : k.last_used_at ? `last used ${new Date(k.last_used_at).toLocaleDateString()}` : "(never used)"}</span>
          {!k.revoked && <button onClick={() => revoke(k.id)} style={tb}>Revoke</button>}
        </div>
      ))}
    </Card>
  );
}

function Report({ traderId, onClose }) {
  const [rep, setRep] = useState(null);
  const [error, setError] = useState("");

  async function load() {
    const { data, error: e } = await supabase.rpc("lender_trader_report", { p_profile_id: traderId });
    if (e) { setError("You no longer have permission to view this trader."); return; }
    setRep(data);
  }
  useEffect(() => { load(); }, [traderId]);

  async function exportCsv() {
    await supabase.rpc("lender_log_export", { p_profile_id: traderId, p_format: "csv" });
    download(`yieldline-${(rep.trader.name || "trader").replace(/\s+/g, "-").toLowerCase()}.csv`, buildCsv(rep));
  }
  async function printReport() {
    await supabase.rpc("lender_log_export", { p_profile_id: traderId, p_format: "print" });
    window.print();
  }

  return (
    <div className="report-modal" style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,0.7)", overflowY: "auto", zIndex: 50, padding: 16 }}>
      <div style={{ maxWidth: 820, margin: "0 auto", background: C.bg, border: `1px solid ${C.border}`, borderRadius: 16, padding: 20 }}>
        <div className="no-print" style={{ display: "flex", justifyContent: "flex-end", gap: 8, marginBottom: 10 }}>
          {rep && <button onClick={exportCsv} style={tb}><Download size={14} /> CSV</button>}
          {rep && <button onClick={printReport} style={tb}><Printer size={14} /> Print or PDF</button>}
          <button onClick={onClose} style={tb}><X size={14} /> Close</button>
        </div>
        {error && <div style={{ color: C.bad, fontFamily: font }}>{error}</div>}
        {!rep && !error && <div style={{ color: C.muted, fontFamily: font }}>Loading...</div>}
        {rep && (
          <>
            <div style={{ fontFamily: head, fontSize: 22, fontWeight: 700, color: C.text }}>{rep.trader.name}</div>
            <div style={{ fontFamily: font, fontSize: 13, color: C.muted, marginBottom: 14 }}>
              {[rep.trader.phone, rep.trader.state, rep.trader.lga].filter(Boolean).join(" | ")} | Generated {new Date(rep.generated_at).toLocaleString()}
            </div>

            <div style={{ display: "flex", gap: 12, flexWrap: "wrap", marginBottom: 14 }}>
              <Card style={{ flex: "1 1 200px" }}>
                <div style={{ fontFamily: font, fontSize: 12, color: C.muted }}>Yieldline score</div>
                <div style={{ fontFamily: head, fontSize: 34, fontWeight: 700, color: rep.score.value === null ? C.warn : C.good }}>
                  {rep.score.value === null ? "Not enough data" : rep.score.value}
                </div>
                <div style={{ fontFamily: font, fontSize: 12.5, color: confColor(rep.score.confidence), fontWeight: 700 }}>
                  Confidence: {rep.score.confidence}
                </div>
                <div style={{ fontFamily: font, fontSize: 11, color: C.muted, marginTop: 6 }}>
                  Model {rep.score.model_version} | Assessed {rep.score.calculated_at ? new Date(rep.score.calculated_at).toLocaleDateString() : "n/a"}
                </div>
              </Card>
              <Card style={{ flex: "2 1 300px" }}>
                <div style={{ fontFamily: font, fontSize: 12, color: C.muted, marginBottom: 4 }}>Explanation</div>
                <div style={{ fontFamily: font, fontSize: 13, color: C.text, lineHeight: 1.5 }}>{rep.score.narrative}</div>
                <div style={{ fontFamily: font, fontSize: 12, color: C.muted, marginTop: 8 }}>
                  BVN verified: {rep.trader.bvn_verified ? "Yes" : "No"} | CAC registered: {rep.trader.cac_registered ? "Yes" : "No"}
                </div>
              </Card>
            </div>

            {(rep.flags || []).length > 0 && (
              <Card style={{ marginBottom: 14, border: `1px solid ${C.warn}` }}>
                <div style={{ fontFamily: font, fontSize: 12, color: C.warn, fontWeight: 700, marginBottom: 6 }}>Trust flags</div>
                {rep.flags.map(f => (
                  <div key={f} style={{ fontFamily: font, fontSize: 13, color: C.text, marginBottom: 3 }}>{f}</div>
                ))}
                <div style={{ fontFamily: font, fontSize: 11.5, color: C.muted, marginTop: 6 }}>Flags are signals to review, not proof of fraud.</div>
              </Card>
            )}

            {rep.score.breakdown?.components && (
              <Card style={{ marginBottom: 14 }}>
                {rep.score.breakdown.components.map(c => (
                  <div key={c.key} style={{ marginBottom: 10 }}>
                    <div style={{ display: "flex", justifyContent: "space-between", fontFamily: font, fontSize: 13, color: C.text, fontWeight: 600 }}>
                      <span>{c.label}</span><span>{c.points} / {c.max}</span>
                    </div>
                    <div style={{ height: 7, background: C.border, borderRadius: 4, margin: "5px 0", overflow: "hidden" }}>
                      <div style={{ height: "100%", width: `${Math.min(100, (c.points / c.max) * 100)}%`, background: C.good }} />
                    </div>
                    <div style={{ fontFamily: font, fontSize: 12, color: C.muted }}>{c.detail}</div>
                  </div>
                ))}
              </Card>
            )}

            <Card style={{ marginBottom: 14 }}>
              <div style={{ fontFamily: head, fontSize: 15, fontWeight: 700, color: C.text, marginBottom: 4 }}>Matched trades</div>
              <div style={{ fontFamily: font, fontSize: 12.5, color: C.muted, marginBottom: 8 }}>
                Trades where both sides recorded the same amount and date with each other. {rep.matched_trades && rep.matched_trades.count > 0 ? `${rep.matched_trades.count} matched.` : "None yet."}
              </div>
              {rep.matched_trades && rep.matched_trades.items && rep.matched_trades.items.length > 0 && (
                <div style={{ fontFamily: font, fontSize: 12.5, color: C.text, marginBottom: 14 }}>
                  {rep.matched_trades.items.map((m, i) => (
                    <div key={i} style={{ padding: "4px 0", borderBottom: `1px solid ${C.border}` }}>{m.date}: {naira(m.amount)}{m.quantity ? `, ${m.quantity} ${m.unit || ""}` : ""} ({m.role === "seller" ? "sold" : "bought"})</div>
                  ))}
                </div>
              )}
              <div style={{ fontFamily: head, fontSize: 15, fontWeight: 700, color: C.text, marginBottom: 8 }}>Trade history (latest 50)</div>
              <div style={{ overflowX: "auto" }}>
                <table style={{ width: "100%", borderCollapse: "collapse", fontFamily: font, fontSize: 12.5, color: C.text }}>
                  <thead>
                    <tr style={{ color: C.muted, textAlign: "left" }}>
                      {["Date", "Description", "Amount", "Status", "Other party", "Ref"].map(h => <th key={h} style={{ padding: "6px 8px", borderBottom: `1px solid ${C.border}` }}>{h}</th>)}
                    </tr>
                  </thead>
                  <tbody>
                    {rep.trades.map((t, i) => (
                      <tr key={i}>
                        <td style={td}>{t.record_date}</td>
                        <td style={td}>{t.label}</td>
                        <td style={td}>{t.direction === "in" ? "+" : "-"}{naira(t.amount)}</td>
                        <td style={{ ...td, color: t.status === "disputed" ? C.bad : t.status === "pending" ? C.warn : C.good }}>{t.status}</td>
                        <td style={td}>{t.counterparty_name || ""}</td>
                        <td style={{ ...td, color: C.muted }}>{t.reference_code}</td>
                      </tr>
                    ))}
                    {rep.trades.length === 0 && <tr><td style={td} colSpan={6}>No trades recorded.</td></tr>}
                  </tbody>
                </table>
              </div>
            </Card>

            <Card>
              <div style={{ fontFamily: head, fontSize: 15, fontWeight: 700, color: C.text, marginBottom: 8 }}>Trade references</div>
              {rep.references.length === 0 && <div style={{ fontFamily: font, fontSize: 13, color: C.muted }}>None listed.</div>}
              {rep.references.map((r, i) => (
                <div key={i} style={{ fontFamily: font, fontSize: 13, color: C.text, padding: "5px 0" }}>
                  {r.name}: <span style={{ color: r.status === "confirmed" ? C.good : C.muted }}>{r.status}</span>
                  {r.frequency_per_month ? ` (${r.frequency_per_month} trades a month)` : ""}
                </div>
              ))}
            </Card>

            <LoansSection traderId={traderId} rep={rep} reload={load} />
            <BatchesSection batches={rep.batches} />

            <div style={{ fontFamily: font, fontSize: 11, color: C.muted, marginTop: 14, lineHeight: 1.5 }}>
              This report supports your credit decision and is not a loan recommendation. The lender remains responsible for credit decisions and any guarantee scheme requirements. Data is shared with the trader's consent and this view has been logged.
            </div>
          </>
        )}
      </div>
    </div>
  );
}

const tb = { display: "inline-flex", alignItems: "center", gap: 6, padding: "8px 12px", borderRadius: 8, border: `1px solid ${C.border}`, background: "transparent", color: C.text, fontFamily: font, fontSize: 13, fontWeight: 600, cursor: "pointer" };
const td = { padding: "7px 8px", borderBottom: `1px solid ${C.border}` };

export default function LenderApp() {
  const [session, setSession] = useState(null);
  const [checking, setChecking] = useState(true);
  const [lender, setLender] = useState(undefined); // undefined = loading, null = not a lender
  const [rows, setRows] = useState([]);
  const [query, setQuery] = useState("");
  const [flagOnly, setFlagOnly] = useState(false);
  const [openId, setOpenId] = useState(null);
  const [phone, setPhone] = useState("");
  const [reqMsg, setReqMsg] = useState("");

  useEffect(() => {
    supabase.auth.getSession().then(({ data: { session } }) => { setSession(session); setChecking(false); });
    const { data: l } = supabase.auth.onAuthStateChange((_e, s) => setSession(s));
    return () => l.subscription.unsubscribe();
  }, []);

  async function loadAll() {
    const { data: me } = await supabase.rpc("lender_me");
    setLender(me || null);
    if (me) {
      const { data } = await supabase.rpc("lender_portfolio");
      setRows(data || []);
    }
  }
  useEffect(() => { if (session) loadAll(); }, [session]);

  async function requestAccess(e) {
    e.preventDefault();
    if (!phone.trim()) return;
    const { data } = await supabase.rpc("lender_request_access", { p_phone: phone });
    setReqMsg(data?.message || "Request sent.");
    setPhone("");
  }

  const stats = useMemo(() => {
    const scored = rows.filter(r => r.score !== null && r.score !== undefined);
    const avg = scored.length ? Math.round(scored.reduce((s, r) => s + r.score, 0) / scored.length) : null;
    const strong = rows.filter(r => r.score_confidence === "high" || r.score_confidence === "medium").length;
    const flagged = rows.filter(r => (r.flags || []).length > 0).length;
    const byState = {};
    rows.forEach(r => { const k = r.state || "Unknown"; byState[k] = (byState[k] || 0) + 1; });
    const byCommodity = {};
    rows.forEach(r => { const k = r.primary_vertical || "Unknown"; byCommodity[k] = (byCommodity[k] || 0) + 1; });
    return { avg, strong, flagged, byState, byCommodity, total: rows.length, scoredCount: scored.length };
  }, [rows]);

  const shown = rows
    .filter(r => !query || (r.name || "").toLowerCase().includes(query.toLowerCase()) || (r.state || "").toLowerCase().includes(query.toLowerCase()))
    .filter(r => !flagOnly || (r.flags || []).length > 0)
    .sort((a, b) => (b.score ?? -1) - (a.score ?? -1));

  async function exportPortfolio() {
    // Each export is logged per trader so traders can see it in their access history.
    await Promise.all(shown.map(r => supabase.rpc("lender_log_export", { p_profile_id: r.trader_id, p_format: "csv" })));
    download(`yieldline-portfolio-${new Date().toISOString().split("T")[0]}.csv`, buildPortfolioCsv(shown));
  }

  const wrapStyle = (
    <style>{`
      @import url('https://fonts.googleapis.com/css2?family=Space+Grotesk:wght@700&family=IBM+Plex+Sans:wght@400;600&display=swap');
      * { box-sizing: border-box; }
      body { background: ${C.bg}; margin: 0; }
      @media print {
        .lender-main, .no-print { display: none !important; }
        .report-modal { position: static !important; background: white !important; overflow: visible !important; }
        .report-modal * { color: #111 !important; border-color: #ccc !important; background: transparent !important; }
      }
    `}</style>
  );

  if (checking) return <div style={{ background: C.bg, minHeight: "100vh" }} />;
  if (!session) return <div style={{ background: C.bg, minHeight: "100vh" }}>{wrapStyle}<SignIn onDone={() => {}} /></div>;
  if (lender === undefined) return <div style={{ background: C.bg, minHeight: "100vh", color: C.muted, fontFamily: font, padding: 40 }}>{wrapStyle}Loading...</div>;
  if (lender === null) {
    return (
      <div style={{ background: C.bg, minHeight: "100vh", padding: 40, textAlign: "center" }}>
        {wrapStyle}
        <div style={{ fontFamily: font, color: C.text, marginBottom: 16 }}>This account is not set up as a lender account.</div>
        <button onClick={() => supabase.auth.signOut()} style={tb}>Sign out</button>
      </div>
    );
  }

  return (
    <div style={{ background: C.bg, minHeight: "100vh" }}>
      {wrapStyle}
      <div className="lender-main" style={{ maxWidth: 1000, margin: "0 auto", padding: "24px 16px 60px" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 20 }}>
          <div>
            <div style={{ fontFamily: head, fontSize: 22, fontWeight: 700, color: C.text }}>{lender.name}</div>
            <div style={{ fontFamily: font, fontSize: 13, color: C.muted }}>Yieldline lender dashboard</div>
          </div>
          <button onClick={() => supabase.auth.signOut()} style={tb}><LogOut size={14} /> Sign out</button>
        </div>

        <div style={{ display: "flex", gap: 12, flexWrap: "wrap", marginBottom: 16 }}>
          <Stat label="Traders who shared with you" value={stats.total} />
          <Stat label={`Average score (${stats.scoredCount} scored)`} value={stats.avg ?? "n/a"} />
          <Stat label="Medium or high confidence" value={stats.strong} />
          <Stat label="With risk flags" value={stats.flagged} />
        </div>

        <div style={{ display: "flex", gap: 12, flexWrap: "wrap", marginBottom: 16 }}>
          <Card style={{ flex: "1 1 280px" }}>
            <div style={{ fontFamily: head, fontSize: 14, fontWeight: 700, color: C.text, marginBottom: 8 }}>By state</div>
            {Object.entries(stats.byState).map(([k, v]) => (
              <div key={k} style={{ fontFamily: font, fontSize: 13, color: C.muted, display: "flex", justifyContent: "space-between", padding: "2px 0" }}><span>{k}</span><span style={{ color: C.text }}>{v}</span></div>
            ))}
            {stats.total === 0 && <div style={{ fontFamily: font, fontSize: 13, color: C.muted }}>No traders yet.</div>}
          </Card>
          <Card style={{ flex: "1 1 280px" }}>
            <div style={{ fontFamily: head, fontSize: 14, fontWeight: 700, color: C.text, marginBottom: 8 }}>By main commodity</div>
            {Object.entries(stats.byCommodity).map(([k, v]) => (
              <div key={k} style={{ fontFamily: font, fontSize: 13, color: C.muted, display: "flex", justifyContent: "space-between", padding: "2px 0", textTransform: "capitalize" }}><span>{k}</span><span style={{ color: C.text }}>{v}</span></div>
            ))}
          </Card>
          <Card style={{ flex: "1 1 280px" }}>
            <div style={{ fontFamily: head, fontSize: 14, fontWeight: 700, color: C.text, marginBottom: 8 }}>Ask a trader for access</div>
            <form onSubmit={requestAccess} style={{ display: "flex", gap: 8 }}>
              <input value={phone} onChange={e => setPhone(e.target.value)} type="tel" placeholder="Trader phone number" style={{ flex: 1, padding: "10px 12px", borderRadius: 8, border: `1px solid ${C.border}`, background: C.bg, color: C.text, fontFamily: font, fontSize: 14 }} />
              <button type="submit" style={{ ...tb, background: C.good, color: "#0e271f", borderColor: C.good }}>Ask</button>
            </form>
            {reqMsg && <div style={{ fontFamily: font, fontSize: 12, color: C.muted, marginTop: 8 }}>{reqMsg}</div>}
          </Card>
        </div>

        <LoanRequestsSection onOpenReport={setOpenId} onChanged={loadAll} />
        <CriteriaCard />
        <LenderMarket lender={lender} />
        <MarketPrices canSubmit={false} />

        <Card>
          <div style={{ display: "flex", gap: 10, flexWrap: "wrap", alignItems: "center", marginBottom: 12 }}>
            <div style={{ display: "flex", alignItems: "center", gap: 6, flex: "1 1 220px", border: `1px solid ${C.border}`, borderRadius: 8, padding: "0 10px", background: C.bg }}>
              <Search size={15} color={C.muted} />
              <input value={query} onChange={e => setQuery(e.target.value)} placeholder="Search name or state" style={{ flex: 1, padding: "10px 4px", border: "none", background: "transparent", color: C.text, fontFamily: font, fontSize: 14, outline: "none" }} />
            </div>
            <label style={{ fontFamily: font, fontSize: 13, color: C.muted, display: "flex", alignItems: "center", gap: 6 }}>
              <input type="checkbox" checked={flagOnly} onChange={e => setFlagOnly(e.target.checked)} /> Only with risk flags
            </label>
            {shown.length > 0 && (
              <button onClick={exportPortfolio} style={tb}><Download size={14} /> Portfolio CSV</button>
            )}
          </div>

          <div style={{ overflowX: "auto" }}>
            <table style={{ width: "100%", borderCollapse: "collapse", fontFamily: font, fontSize: 13, color: C.text }}>
              <thead>
                <tr style={{ color: C.muted, textAlign: "left" }}>
                  {["Trader", "State", "Score", "Confidence", "Confirmed sales", "Confirmed volume", "Last activity", "Flags"].map(h => (
                    <th key={h} style={{ padding: "8px", borderBottom: `1px solid ${C.border}`, whiteSpace: "nowrap" }}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {shown.map(r => (
                  <tr key={r.trader_id} onClick={() => setOpenId(r.trader_id)} style={{ cursor: "pointer" }}>
                    <td style={{ ...td, fontWeight: 600 }}>{r.name}</td>
                    <td style={td}>{r.state || ""}</td>
                    <td style={{ ...td, fontFamily: head, fontWeight: 700, color: r.score ? C.good : C.muted }}>{r.score ?? "No score"}</td>
                    <td style={{ ...td, color: confColor(r.score_confidence), fontWeight: 700, textTransform: "capitalize" }}>{r.score_confidence}</td>
                    <td style={td}>{r.trusted_sales}</td>
                    <td style={td}>{naira(r.trusted_volume)}</td>
                    <td style={td}>{r.last_activity || "None"}</td>
                    <td style={td}>
                      {(r.flags || []).map(f => (
                        <span key={f} style={{ display: "inline-flex", alignItems: "center", gap: 3, color: C.warn, border: `1px solid ${C.warn}`, borderRadius: 10, padding: "1px 8px", fontSize: 11, marginRight: 4, marginBottom: 2 }}>
                          <AlertTriangle size={10} /> {f}
                        </span>
                      ))}
                    </td>
                  </tr>
                ))}
                {shown.length === 0 && (
                  <tr><td colSpan={8} style={{ ...td, color: C.muted }}>
                    {rows.length === 0 ? "No traders have shared their profile with you yet. Use \"Ask a trader for access\" above." : "No traders match your search."}
                  </td></tr>
                )}
              </tbody>
            </table>
          </div>
        </Card>

        <ApiKeysCard />

        <div style={{ fontFamily: font, fontSize: 11.5, color: C.muted, marginTop: 16, lineHeight: 1.5 }}>
          Yieldline scores support your own credit assessment. They are not a loan approval or a guarantee scheme eligibility decision. Every view of a trader profile is recorded and visible to the trader.
        </div>
      </div>

      {openId && <Report traderId={openId} onClose={() => setOpenId(null)} />}
    </div>
  );
}
