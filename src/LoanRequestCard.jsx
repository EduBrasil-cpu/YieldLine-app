import React, { useEffect, useState, useCallback } from "react";
import { Handshake } from "lucide-react";
import { supabase } from "./supabaseClient";
import { computeSafeBorrow } from "./forecast";

const C = { bg: "#0e271f", panel: "#12352a", border: "#22503f", text: "#F2F7F4", muted: "#8FA79C", good: "#34D399", warn: "#E3B341", bad: "#E36658" };
const f = { fontFamily: "'IBM Plex Sans', sans-serif" };
const h = { fontFamily: "'Space Grotesk', sans-serif" };
const naira = (n) => `₦${Math.round(Number(n) || 0).toLocaleString()}`;
const PURPOSES = ["Buy stock", "Pay a supplier", "Transport", "Equipment", "Advance on what buyers owe me", "Other"];
const STATUS_TEXT = { open: "Open", cancelled: "Cancelled", closed: "Closed", expired: "Expired" };

export default function LoanRequestCard({ profileId }) {
  const [requests, setRequests] = useState(null);
  const [backing, setBacking] = useState([]); // confirmed, unpaid credit sales
  const [safe, setSafe] = useState(null);
  const [amount, setAmount] = useState("");
  const [days, setDays] = useState(30);
  const [purpose, setPurpose] = useState("Buy stock");
  const [useBacking, setUseBacking] = useState(false);
  const [consent, setConsent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  const [err, setErr] = useState("");

  const load = useCallback(async () => {
    const { data, error } = await supabase.rpc("my_loan_requests");
    if (!error) setRequests(data || []);
    const since = new Date(Date.now() - 130 * 86400000).toISOString().slice(0, 10);
    const { data: recs } = await supabase
      .from("records")
      .select("id,direction,record_type,amount,amount_paid,payment_method,due_date,record_date,verification_status,counterparty_phone")
      .eq("profile_id", profileId)
      .gte("record_date", since)
      .limit(2000);
    if (recs) {
      setSafe(computeSafeBorrow(recs));
      setBacking(recs.filter(r =>
        r.direction === "in" && r.record_type === "sale" && r.payment_method === "credit" &&
        (r.verification_status === "confirmed" || r.verification_status === "verified") &&
        Number(r.amount_paid || 0) < Number(r.amount || 0)));
    }
  }, [profileId]);

  useEffect(() => { load(); }, [load]);

  if (requests === null) return null;

  const backingTotal = backing.reduce((s, r) => s + Number(r.amount) - Number(r.amount_paid || 0), 0);
  const amt = parseFloat(amount) || 0;
  const safeForTerm = safe && safe.ready ? (safe.terms.find(t => t.days === days) || {}).amount : null;
  const overSafe = safeForTerm !== null && safeForTerm !== undefined && amt > safeForTerm && !useBacking;

  async function submit() {
    setErr(""); setMsg("");
    if (!(amt > 0)) { setErr("Enter how much you need."); return; }
    if (!consent) { setErr("Tick the box to agree to share your report."); return; }
    setBusy(true);
    const { data, error } = await supabase.rpc("create_loan_request", {
      p_amount: amt, p_days: days, p_purpose: purpose,
      p_backing: useBacking ? backing.map(r => r.id) : [], p_consent: true,
    });
    setBusy(false);
    if (error) { setErr(error.message || "Could not send. Try again."); return; }
    setMsg(data && data.matched_lenders > 0
      ? `Sent. ${data.matched_lenders} lender${data.matched_lenders === 1 ? "" : "s"} match your request. You will see their reply here.`
      : "Sent. No lender matches yet. We keep it open for 30 days and show it to lenders who match.");
    setAmount(""); setConsent(false); setUseBacking(false);
    load();
  }

  async function cancel(id) {
    await supabase.rpc("cancel_loan_request", { p_id: id });
    load();
  }

  const chip = (on) => ({
    padding: "7px 12px", borderRadius: 8, fontSize: 12.5, cursor: "pointer", ...f, fontWeight: 600,
    border: `1px solid ${on ? C.good : C.border}`, background: on ? C.good : "transparent", color: on ? "#0e271f" : C.muted,
  });

  return (
    <div style={{ background: C.panel, border: `1px solid ${C.border}`, borderRadius: 14, padding: "16px 18px" }}>
      <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 4 }}>
        <Handshake size={20} color={C.good} />
        <span style={{ ...h, fontSize: 15, fontWeight: 700, color: C.text }}>Ask lenders for a loan</span>
      </div>
      <div style={{ ...f, fontSize: 12.5, color: C.muted, lineHeight: 1.5, marginBottom: 12 }}>
        Say how much you need. Yieldline shows your request to lenders whose rules fit. Yieldline does not lend and cannot promise you a loan.
      </div>

      <div style={{ ...f, fontSize: 12.5, color: C.muted, marginBottom: 6 }}>How much do you need? (₦)</div>
      <input type="number" value={amount} onChange={e => setAmount(e.target.value)} placeholder="e.g. 300000" style={{
        width: "100%", padding: "12px 14px", borderRadius: 10, border: `1px solid ${C.border}`, background: C.bg, color: C.text, ...f, fontSize: 15, marginBottom: 12 }} />

      <div style={{ ...f, fontSize: 12.5, color: C.muted, marginBottom: 6 }}>For how long?</div>
      <div style={{ display: "flex", gap: 6, marginBottom: 12 }}>
        {[30, 60, 90].map(d => <button key={d} onClick={() => setDays(d)} style={chip(days === d)}>{d} days</button>)}
      </div>

      <div style={{ ...f, fontSize: 12.5, color: C.muted, marginBottom: 6 }}>What is it for?</div>
      <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginBottom: 12 }}>
        {PURPOSES.map(p => (
          <button key={p} onClick={() => { setPurpose(p); if (p.startsWith("Advance") && backing.length) setUseBacking(true); }} style={chip(purpose === p)}>{p}</button>
        ))}
      </div>

      {backing.length > 0 && (
        <label style={{ display: "flex", gap: 8, alignItems: "flex-start", ...f, fontSize: 13, color: C.text, marginBottom: 12 }}>
          <input type="checkbox" checked={useBacking} onChange={e => setUseBacking(e.target.checked)} style={{ marginTop: 3 }} />
          <span>Use what buyers owe me as backing: {naira(backingTotal)} from {backing.length} sale{backing.length === 1 ? "" : "s"} that buyers confirmed. Lenders see that these buyers agreed to pay.</span>
        </label>
      )}

      {overSafe && (
        <div style={{ ...f, fontSize: 12.5, color: C.warn, marginBottom: 12 }}>
          This is more than the {naira(safeForTerm)} we calculate you can comfortably repay over {days} days. Asking for more is your choice, but borrowing more than you can repay is risky.
        </div>
      )}

      <label style={{ display: "flex", gap: 8, alignItems: "flex-start", ...f, fontSize: 12.5, color: C.muted, marginBottom: 12, lineHeight: 1.5 }}>
        <input type="checkbox" checked={consent} onChange={e => setConsent(e.target.checked)} style={{ marginTop: 3 }} />
        <span>I agree that lenders whose rules match can see my full verified report, including buyer names, so they can decide. I can turn off a lender's access later in Privacy.</span>
      </label>

      {err && <div style={{ ...f, fontSize: 13, color: C.bad, marginBottom: 8 }}>{err}</div>}
      {msg && <div style={{ ...f, fontSize: 13, color: C.good, marginBottom: 8 }}>{msg}</div>}
      <button onClick={submit} disabled={busy} style={{
        width: "100%", padding: "13px", borderRadius: 10, border: "none", background: busy ? C.border : C.good, color: "#0e271f",
        ...h, fontSize: 14, fontWeight: 700, cursor: busy ? "not-allowed" : "pointer" }}>
        {busy ? "..." : "Send my request"}
      </button>

      {requests.length > 0 && (
        <div style={{ marginTop: 16 }}>
          <div style={{ ...h, fontSize: 14, fontWeight: 700, color: C.text, marginBottom: 6 }}>My requests</div>
          {requests.map(r => (
            <div key={r.id} style={{ borderTop: `1px solid ${C.border}`, padding: "10px 0" }}>
              <div style={{ display: "flex", justifyContent: "space-between", gap: 8 }}>
                <div>
                  <div style={{ ...h, fontSize: 15, fontWeight: 700, color: C.text }}>{naira(r.amount)} for {r.term_days} days</div>
                  <div style={{ ...f, fontSize: 12, color: C.muted }}>{r.purpose || "No purpose given"}{r.backing_amount > 0 ? `. Backed by ${naira(r.backing_amount)} owed by buyers.` : ""}</div>
                </div>
                <div style={{ ...f, fontSize: 12, fontWeight: 700, color: r.status === "open" ? C.good : C.muted }}>{STATUS_TEXT[r.status] || r.status}</div>
              </div>
              {r.status === "open" && (
                <div style={{ ...f, fontSize: 12, color: C.muted, marginTop: 4 }}>
                  {r.matched} lender{r.matched === 1 ? "" : "s"} match. Open until {String(r.expires_at).slice(0, 10)}.
                </div>
              )}
              {(r.responses || []).map((x, i) => (
                <div key={i} style={{ ...f, fontSize: 12.5, marginTop: 6, color: x.status === "interested" ? C.good : C.muted }}>
                  {x.lender_name}: {x.status === "interested" ? "interested" : "declined"}
                  {x.message ? `. "${x.message}"` : ""}
                  {x.contact_email ? ` Contact: ${x.contact_email}` : ""}
                </div>
              ))}
              {r.status === "open" && (
                <button onClick={() => cancel(r.id)} style={{
                  marginTop: 8, padding: "5px 10px", borderRadius: 8, border: `1px solid ${C.border}`, background: "transparent",
                  color: C.muted, ...f, fontSize: 12, cursor: "pointer" }}>Cancel request</button>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
