import React, { useState } from "react";
import { Landmark } from "lucide-react";
import { supabase } from "./supabaseClient";

const C = { bg: "#0e271f", panel: "#12352a", border: "#22503f", text: "#F2F7F4", muted: "#8FA79C", good: "#34D399", warn: "#E3B341", bad: "#E36658" };
const f = { fontFamily: "'IBM Plex Sans', sans-serif" };
const h = { fontFamily: "'Space Grotesk', sans-serif" };
const naira = (n) => `₦${Math.round(Number(n) || 0).toLocaleString()}`;

function fileToBase64(file) {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result).split(",")[1]);
    r.onerror = reject;
    r.readAsDataURL(file);
  });
}

const words = (s) => String(s || "").toLowerCase().replace(/[^a-z ]/g, " ").split(/\s+/).filter(w => w.length > 2 && !["alhaji", "alh", "mrs", "mallam", "mr", "the", "and", "ltd", "for", "from"].includes(w));

// A credit in the statement is suggested for an unpaid credit sale when the
// amount fits what is still owed, it came on or after the sale date, and
// either the sender name shares a word with the buyer name or the amount is
// exactly what is owed. Nothing is applied until the trader taps Apply.
export function suggestMatches(lines, sales, usedRefs) {
  const used = new Set();
  const out = [];
  const credits = lines.filter(l => l.direction === "in" && !(l.reference && usedRefs.has(l.reference)));
  for (const l of credits) {
    let best = null;
    for (const s of sales) {
      if (used.has(s.id)) continue;
      const owed = Number(s.amount) - Number(s.amount_paid || 0);
      if (!(l.amount > 0) || l.amount > owed + 0.001) continue;
      if (l.date < String(s.record_date).slice(0, 10)) continue;
      const nameHit = words(l.sender || l.description).some(w => words(s.counterparty_name).includes(w));
      const exact = Math.abs(l.amount - owed) < 0.001;
      if (!nameHit && !exact) continue;
      const score = (nameHit ? 2 : 0) + (exact ? 1 : 0);
      if (!best || score > best.score) best = { s, score, owed, nameHit, exact };
    }
    if (best) { used.add(best.s.id); out.push({ line: l, sale: best.s, owed: best.owed, strong: best.nameHit && best.exact }); }
  }
  return out;
}

export default function BankStatement({ profileId, refreshKey, onChanged }) {
  const [open, setOpen] = useState(false);
  const [consent, setConsent] = useState(false);
  const [file, setFile] = useState(null);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [matches, setMatches] = useState(null);
  const [counts, setCounts] = useState(null);
  const [applied, setApplied] = useState({});

  async function read() {
    setError(""); setMatches(null);
    if (!consent) { setError("Tick the box first."); return; }
    if (!file && !text.trim()) { setError("Choose a statement file or paste the text."); return; }
    setBusy(true);
    try {
      const { data: sales } = await supabase.from("records")
        .select("id,amount,amount_paid,record_date,counterparty_name,label")
        .eq("profile_id", profileId).eq("direction", "in").eq("record_type", "sale").eq("payment_method", "credit").limit(300);
      const unpaid = (sales || []).filter(s => Number(s.amount_paid || 0) < Number(s.amount));
      const { data: refRows } = await supabase.from("records").select("bank_reference").eq("profile_id", profileId).not("bank_reference", "is", null).limit(1000);
      const usedRefs = new Set((refRows || []).map(r => r.bank_reference));

      const { data: sess } = await supabase.auth.getSession();
      const body = { profile_id: profileId, consent: true };
      if (file) { body.file_base64 = await fileToBase64(file); body.file_media_type = file.type || "application/pdf"; }
      else body.text = text;
      const res = await fetch("https://bhkrnjeckpklbbrbpovh.supabase.co/functions/v1/parse-bank-statement", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${sess?.session?.access_token || ""}`, apikey: "sb_publishable_sIVbYD3393MmQhb3_qG6-g_sz_6xhp9" },
        body: JSON.stringify(body),
      });
      const data = await res.json().catch(() => ({ error: "The reading service did not answer. Please try again." }));
      if (data.error) { setError(data.error); setBusy(false); return; }
      const lines = data.lines || [];
      setCounts({ lines: lines.length, credits: lines.filter(l => l.direction === "in").length, unpaid: unpaid.length });
      setMatches(suggestMatches(lines, unpaid, usedRefs));
      setFile(null); setText(""); // the statement is not kept
    } catch (e) {
      setError("Could not reach the server. Please try again.");
    }
    setBusy(false);
  }

  async function apply(m, i) {
    setError("");
    const { error: err } = await supabase.rpc("apply_bank_payment", { p_record: m.sale.id, p_amount: m.line.amount, p_reference: m.line.reference || `${m.line.date} ${m.line.amount}` });
    if (err) { setError("Could not record this payment. Please try again."); return; }
    setApplied(a => ({ ...a, [i]: true }));
    if (onChanged) onChanged();
  }

  const box = { background: C.panel, border: `1px solid ${C.border}`, borderRadius: 14, padding: "16px 18px", marginBottom: 22 };
  return (
    <div style={box}>
      <button onClick={() => setOpen(!open)} style={{ all: "unset", cursor: "pointer", display: "flex", alignItems: "center", gap: 10, width: "100%" }}>
        <Landmark size={18} color={C.good} />
        <div style={{ flex: 1 }}>
          <div style={{ ...h, fontSize: 16, fontWeight: 700, color: C.text }}>Bank statement</div>
          <div style={{ ...f, fontSize: 12.5, color: C.muted }}>Find payments that match what buyers owe you</div>
        </div>
        <div style={{ ...f, fontSize: 12, color: C.good }}>{open ? "Close" : "Open"}</div>
      </button>
      {open && (
        <div style={{ marginTop: 14 }}>
          <label style={{ display: "flex", gap: 8, ...f, fontSize: 13, color: C.text, marginBottom: 12 }}>
            <input type="checkbox" checked={consent} onChange={e => setConsent(e.target.checked)} />
            <span>I allow Yieldline to read this statement once to find payments from my buyers. The statement is not saved. Only a payment I choose to apply is recorded.</span>
          </label>
          <input type="file" accept="application/pdf,image/*" onChange={e => setFile(e.target.files[0] || null)} style={{ ...f, color: C.muted, fontSize: 13, marginBottom: 10, maxWidth: "100%" }} />
          <div style={{ ...f, fontSize: 12, color: C.muted, marginBottom: 6 }}>Or paste the statement text</div>
          <textarea value={text} onChange={e => setText(e.target.value)} rows={4} style={{ width: "100%", boxSizing: "border-box", padding: 10, borderRadius: 10, border: `1px solid ${C.border}`, background: C.bg, color: C.text, ...f, fontSize: 13 }} />
          {error && <div style={{ color: C.bad, ...f, fontSize: 13, margin: "8px 0" }}>{error}</div>}
          <button onClick={read} disabled={busy} style={{ width: "100%", marginTop: 10, padding: 12, borderRadius: 10, border: "none", background: C.good, color: "#0e271f", ...f, fontWeight: 700, fontSize: 14, cursor: "pointer", opacity: busy ? 0.6 : 1 }}>
            {busy ? "Reading..." : "Find matching payments"}
          </button>
          {counts && (
            <div style={{ ...f, fontSize: 12.5, color: C.muted, marginTop: 12 }}>
              Read {counts.lines} lines, {counts.credits} payments in. You have {counts.unpaid} unpaid credit sales.
            </div>
          )}
          {matches && matches.length === 0 && <div style={{ ...f, fontSize: 13, color: C.text, marginTop: 8 }}>No payment matched an unpaid credit sale.</div>}
          {matches && matches.map((m, i) => (
            <div key={i} style={{ border: `1px solid ${C.border}`, borderRadius: 10, padding: "10px 12px", marginTop: 10 }}>
              <div style={{ ...f, fontSize: 13, color: C.text }}>{naira(m.line.amount)} came in on {m.line.date}{m.line.sender ? ` from ${m.line.sender}` : ""}</div>
              <div style={{ ...f, fontSize: 12.5, color: C.muted, margin: "4px 0 8px" }}>
                Looks like payment for: {m.sale.label}{m.sale.counterparty_name ? ` (${m.sale.counterparty_name})` : ""}. Still owed {naira(m.owed)}. {m.strong ? "Name and amount both match." : "Check this is the right sale."}
              </div>
              {applied[i]
                ? <div style={{ ...f, fontSize: 12.5, color: C.good }}>Payment seen in bank statement. Recorded.</div>
                : <button onClick={() => apply(m, i)} style={{ padding: "8px 14px", borderRadius: 8, border: "none", background: C.good, color: "#0e271f", ...f, fontWeight: 700, fontSize: 13, cursor: "pointer" }}>Apply this payment</button>}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
