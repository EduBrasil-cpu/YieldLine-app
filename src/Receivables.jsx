import React, { useEffect, useState, useCallback } from "react";
import { HandCoins, Send } from "lucide-react";
import { supabase } from "./supabaseClient";

const C = { bg: "#0e271f", panel: "#12352a", border: "#22503f", text: "#F2F7F4", muted: "#8FA79C", good: "#34D399", warn: "#E3B341", bad: "#E36658" };
const naira = (n) => `₦${Math.round(Number(n) || 0).toLocaleString()}`;
const f = { fontFamily: "'IBM Plex Sans', sans-serif" };
const h = { fontFamily: "'Space Grotesk', sans-serif" };

function toWhatsAppNumber(phone) {
  const digits = (phone || "").replace(/\D/g, "");
  if (digits.startsWith("234")) return digits;
  if (digits.startsWith("0")) return "234" + digits.slice(1);
  return digits;
}

export function daysLate(due, todayStr) {
  if (!due) return 0;
  return Math.floor((new Date(todayStr + "T00:00:00Z") - new Date(String(due).slice(0, 10) + "T00:00:00Z")) / 86400000);
}

export default function Receivables({ profileId, traderName, refreshKey, onChanged }) {
  const [rows, setRows] = useState(null);
  const [openId, setOpenId] = useState(null);
  const [payAmount, setPayAmount] = useState("");
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState("");
  const today = new Date().toISOString().slice(0, 10);

  const load = useCallback(async () => {
    const { data, error } = await supabase
      .from("records")
      .select("id,label,amount,amount_paid,due_date,record_date,counterparty_name,counterparty_phone,confirm_token,reference_code,verification_status")
      .eq("profile_id", profileId)
      .eq("direction", "in")
      .eq("record_type", "sale")
      .eq("payment_method", "credit")
      .order("due_date", { ascending: true })
      .limit(200);
    if (error || !data) return;
    setRows(data.filter(r => Number(r.amount_paid || 0) < Number(r.amount || 0)));
  }, [profileId]);

  useEffect(() => { load(); }, [load, refreshKey]);

  if (!rows || rows.length === 0) return null;

  const outstanding = (r) => Number(r.amount) - Number(r.amount_paid || 0);
  const total = rows.reduce((s, r) => s + outstanding(r), 0);
  const overdueTotal = rows.filter(r => r.due_date && r.due_date < today).reduce((s, r) => s + outstanding(r), 0);

  function remind(r) {
    const who = r.counterparty_name ? `Hello ${r.counterparty_name}, ` : "Hello, ";
    const due = r.due_date ? ` It was due on ${r.due_date}.` : "";
    const link = (r.verification_status || "pending") === "pending" && r.confirm_token
      ? ` Please also confirm the trade here: ${window.location.origin}/confirm/${r.confirm_token}` : "";
    const text = `${who}a friendly reminder from ${traderName || "your supplier"}: ${naira(outstanding(r))} is still unpaid for ${r.label}.${due} Please pay when you can. Reference ${r.reference_code}.${link}`;
    window.open(`https://wa.me/${toWhatsAppNumber(r.counterparty_phone)}?text=${encodeURIComponent(text)}`, "_blank");
  }

  async function savePayment(r, full) {
    const add = full ? outstanding(r) : parseFloat(payAmount);
    if (!(add > 0)) { setNote("Enter the amount paid."); return; }
    const paid = Math.min(Number(r.amount), Number(r.amount_paid || 0) + add);
    setBusy(true);
    const { error } = await supabase.from("records").update({ amount_paid: paid }).eq("id", r.id);
    setBusy(false);
    if (error) { setNote("Could not save. Check your network and try again."); return; }
    setNote(""); setOpenId(null); setPayAmount("");
    await load();
    if (onChanged) onChanged();
  }

  const small = {
    display: "inline-flex", alignItems: "center", gap: 5, padding: "6px 11px", borderRadius: 8,
    border: `1px solid ${C.border}`, background: "transparent", color: C.text, ...f, fontSize: 12, fontWeight: 600, cursor: "pointer",
  };

  return (
    <div style={{ background: C.panel, border: `1px solid ${C.border}`, borderRadius: 14, padding: "16px 18px" }}>
      <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 4 }}>
        <HandCoins size={20} color={C.good} />
        <span style={{ ...h, fontSize: 15, fontWeight: 700, color: C.text }}>Who owes you</span>
      </div>
      <div style={{ ...h, fontSize: 24, fontWeight: 700, color: C.text }}>{naira(total)}</div>
      {overdueTotal > 0 && <div style={{ ...f, fontSize: 12.5, color: C.bad, marginBottom: 6 }}>{naira(overdueTotal)} is past the due date</div>}

      {rows.map(r => {
        const late = daysLate(r.due_date, today);
        return (
          <div key={r.id} style={{ padding: "10px 0", borderTop: `1px solid ${C.border}`, marginTop: 8 }}>
            <div style={{ display: "flex", justifyContent: "space-between", gap: 8 }}>
              <div style={{ minWidth: 0 }}>
                <div style={{ ...f, fontSize: 14, fontWeight: 600, color: C.text }}>{r.counterparty_name || "Buyer"}</div>
                <div style={{ ...f, fontSize: 12, color: C.muted, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{r.label}</div>
                <div style={{ ...f, fontSize: 12, color: late > 0 ? C.bad : C.muted }}>
                  {r.due_date ? (late > 0 ? `${late} day${late === 1 ? "" : "s"} late` : `Due ${r.due_date}`) : "No due date"}
                </div>
              </div>
              <div style={{ textAlign: "right" }}>
                <div style={{ ...h, fontSize: 15, fontWeight: 700, color: C.warn }}>{naira(outstanding(r))}</div>
                {Number(r.amount_paid) > 0 && <div style={{ ...f, fontSize: 11.5, color: C.muted }}>of {naira(r.amount)}</div>}
              </div>
            </div>
            <div style={{ display: "flex", gap: 8, marginTop: 8, flexWrap: "wrap" }}>
              <button style={{ ...small, opacity: r.counterparty_phone ? 1 : 0.5 }} disabled={!r.counterparty_phone} onClick={() => remind(r)}>
                <Send size={13} /> Remind on WhatsApp
              </button>
              <button style={small} onClick={() => { setOpenId(openId === r.id ? null : r.id); setPayAmount(""); setNote(""); }}>Got paid</button>
            </div>
            {!r.counterparty_phone && <div style={{ ...f, fontSize: 11.5, color: C.muted, marginTop: 4 }}>Add the buyer phone number on the record to send reminders.</div>}
            {openId === r.id && (
              <div style={{ marginTop: 8 }}>
                <div style={{ display: "flex", gap: 8 }}>
                  <input type="number" value={payAmount} onChange={e => setPayAmount(e.target.value)} placeholder="Amount paid (₦)" style={{
                    flex: 1, minWidth: 0, padding: "10px 12px", borderRadius: 10, border: `1px solid ${C.border}`, background: C.bg, color: C.text, ...f, fontSize: 14 }} />
                  <button disabled={busy} onClick={() => savePayment(r, false)} style={{ ...small, background: C.good, color: "#0e271f", border: "none" }}>Save</button>
                </div>
                <button disabled={busy} onClick={() => savePayment(r, true)} style={{ ...small, marginTop: 8 }}>Paid in full ({naira(outstanding(r))})</button>
                {note && <div style={{ ...f, fontSize: 12, color: C.bad, marginTop: 6 }}>{note}</div>}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
