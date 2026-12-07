import React, { useState, useEffect } from "react";
import { Send, Truck, ArrowUpRight, ArrowDownLeft, X } from "lucide-react";
import { supabase } from "./supabaseClient";
import { t } from "./translations";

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

function naira(kobo) {
  return `₦${(kobo / 100).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

export default function TradePayments({ profileId, language = "en" }) {
  const [wallet, setWallet] = useState(null);
  const [traders, setTraders] = useState([]);
  const [payments, setPayments] = useState([]);
  const [showForm, setShowForm] = useState(false);
  const [recipientId, setRecipientId] = useState("");
  const [amount, setAmount] = useState("");
  const [purpose, setPurpose] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const [confirmed, setConfirmed] = useState(null);

  async function loadData() {
    const { data: w } = await supabase.from("wallets").select("*").eq("profile_id", profileId).maybeSingle();
    setWallet(w);

    // Other traders who have a consented, named profile — real trading
    // partners on the platform, not a hardcoded list.
    // Row security hides other traders' profiles, so the list of people
    // you can pay comes from a database function that returns names only,
    // and only for traders whose wallet can receive money.
    const { data: otherTraders } = await supabase.rpc("payable_traders");
    setTraders(otherTraders || []);
    if (otherTraders && otherTraders.length > 0 && !recipientId) setRecipientId(otherTraders[0].id);

    const { data: tx } = await supabase
      .from("transactions")
      .select("*")
      .eq("profile_id", profileId)
      .eq("category", "trader_payment")
      .order("created_at", { ascending: false })
      .limit(15);
    setPayments(tx || []);
  }

  useEffect(() => { loadData(); }, [profileId]);

  async function submitPayment(e) {
    e.preventDefault();
    setError(null);
    const amt = Math.round(parseFloat(amount) * 100);
    if (!amt || amt <= 0) {
      setError("Enter a valid amount.");
      return;
    }
    if (!recipientId) {
      setError("Choose who you're paying.");
      return;
    }

    setBusy(true);
    const { data, error: rpcError } = await supabase.rpc("transfer_between_wallets", {
      p_sender_profile_id: profileId,
      p_recipient_profile_id: recipientId,
      p_amount_kobo: amt,
      p_purpose: purpose || null,
    });
    setBusy(false);

    if (rpcError || data?.error) {
      setError(data?.error || "Payment failed. Please try again.");
      return;
    }

    const recipient = traders.find(tr => tr.id === recipientId);
    setConfirmed({ amount: amt, to: recipient?.name || "trader" });
    setShowForm(false);
    setAmount("");
    setPurpose("");
    loadData();
    setTimeout(() => setConfirmed(null), 3500);
  }

  if (!wallet) {
    return <div style={{ color: C.muted, fontFamily: "'IBM Plex Sans', sans-serif", textAlign: "center", padding: 20 }}>Loading...</div>;
  }

  return (
    <div>
      <div style={{ background: C.panel, border: `1px solid ${C.border}`, borderRadius: 16, padding: "18px 20px", marginBottom: 18, display: "flex", justifyContent: "space-between", alignItems: "center" }}>
        <div>
          <div style={{ fontFamily: "'IBM Plex Sans', sans-serif", fontSize: 12.5, color: C.muted }}>Wallet balance</div>
          <div style={{ fontFamily: "'Space Grotesk', sans-serif", fontSize: 22, fontWeight: 700, color: C.text }}>{naira(wallet.balance_kobo)}</div>
        </div>
        <button onClick={() => setShowForm(true)} disabled={wallet.status !== "active" || traders.length === 0} style={{
          display: "flex", alignItems: "center", gap: 6, padding: "10px 16px", borderRadius: 10,
          border: "none", background: wallet.status === "active" ? C.good : C.border,
          color: wallet.status === "active" ? "#0e271f" : C.muted,
          fontFamily: "'IBM Plex Sans', sans-serif", fontWeight: 700, fontSize: 13,
          cursor: wallet.status === "active" ? "pointer" : "not-allowed"
        }}>
          <Send size={15} /> Pay a trader
        </button>
      </div>

      {traders.length === 0 && (
        <div style={{ fontFamily: "'IBM Plex Sans', sans-serif", fontSize: 12.5, color: C.muted, textAlign: "center", marginBottom: 18 }}>
          No other traders on the platform yet to pay.
        </div>
      )}

      <div style={{ background: C.panel, border: `1px solid ${C.border}`, borderRadius: 14, padding: "16px 18px" }}>
        <div style={{ fontFamily: "'Space Grotesk', sans-serif", fontSize: 15, fontWeight: 700, color: C.text, marginBottom: 6 }}>
          Trade payments
        </div>
        {payments.length === 0 && (
          <div style={{ fontFamily: "'IBM Plex Sans', sans-serif", fontSize: 13, color: C.muted, padding: "12px 0" }}>
            No payments to other traders yet.
          </div>
        )}
        {payments.map(p => {
          const isCredit = p.direction === "credit";
          return (
            <div key={p.id} style={{ display: "flex", alignItems: "center", gap: 12, padding: "12px 0", borderBottom: `1px solid ${C.border}` }}>
              {isCredit
                ? <ArrowDownLeft size={20} color={C.good} />
                : (p.purpose?.toLowerCase().includes("freight") ? <Truck size={20} color={C.warn} /> : <ArrowUpRight size={20} color={C.warn} />)
              }
              <div style={{ flex: 1 }}>
                <div style={{ fontFamily: "'IBM Plex Sans', sans-serif", fontSize: 14, fontWeight: 600, color: C.text }}>
                  {p.counterparty_name || "Trader"}
                </div>
                {p.purpose && <div style={{ fontFamily: "'IBM Plex Sans', sans-serif", fontSize: 11.5, color: C.muted, marginTop: 2 }}>{p.purpose}</div>}
              </div>
              <div style={{ fontFamily: "'Space Grotesk', sans-serif", fontSize: 14, fontWeight: 700, color: isCredit ? C.good : C.text }}>
                {isCredit ? "+" : "-"}{naira(p.amount_kobo)}
              </div>
            </div>
          );
        })}
      </div>

      {showForm && (
        <div style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,0.6)", display: "flex", alignItems: "flex-end", zIndex: 50 }}>
          <form onSubmit={submitPayment} style={{ background: C.panel, width: "100%", borderRadius: "20px 20px 0 0", padding: 20 }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 16 }}>
              <span style={{ fontFamily: "'Space Grotesk', sans-serif", fontSize: 17, fontWeight: 700, color: C.text }}>Pay a trader</span>
              <button type="button" onClick={() => setShowForm(false)} style={{ background: "none", border: "none", cursor: "pointer" }}>
                <X size={22} color={C.muted} />
              </button>
            </div>

            <div style={{ fontFamily: "'IBM Plex Sans', sans-serif", fontSize: 12.5, color: C.muted, marginBottom: 6 }}>Pay to</div>
            <select value={recipientId} onChange={e => setRecipientId(e.target.value)} style={{
              width: "100%", padding: "12px 14px", borderRadius: 10, border: `1px solid ${C.border}`,
              background: C.bg, color: C.text, fontFamily: "'IBM Plex Sans', sans-serif", fontSize: 15, marginBottom: 14
            }}>
              {traders.map(tr => <option key={tr.id} value={tr.id}>{tr.name}</option>)}
            </select>

            <div style={{ fontFamily: "'IBM Plex Sans', sans-serif", fontSize: 12.5, color: C.muted, marginBottom: 6 }}>Amount (₦)</div>
            <input type="number" value={amount} onChange={e => setAmount(e.target.value)} placeholder="0.00" style={{
              width: "100%", padding: "12px 14px", borderRadius: 10, border: `1px solid ${C.border}`,
              background: C.bg, color: C.text, fontFamily: "'IBM Plex Sans', sans-serif", fontSize: 15, marginBottom: 14
            }} />

            <div style={{ fontFamily: "'IBM Plex Sans', sans-serif", fontSize: 12.5, color: C.muted, marginBottom: 6 }}>Purpose (optional)</div>
            <input value={purpose} onChange={e => setPurpose(e.target.value)} placeholder="e.g. grain purchase, freight" style={{
              width: "100%", padding: "12px 14px", borderRadius: 10, border: `1px solid ${C.border}`,
              background: C.bg, color: C.text, fontFamily: "'IBM Plex Sans', sans-serif", fontSize: 15, marginBottom: 14
            }} />

            {error && <div style={{ color: C.bad, fontFamily: "'IBM Plex Sans', sans-serif", fontSize: 13, marginBottom: 8 }}>{error}</div>}

            <button type="submit" disabled={busy} style={{
              width: "100%", padding: "14px", borderRadius: 12, border: "none",
              background: busy ? C.border : C.good, color: busy ? C.muted : "#0e271f",
              fontFamily: "'Space Grotesk', sans-serif", fontSize: 15, fontWeight: 700,
              cursor: busy ? "not-allowed" : "pointer"
            }}>
              {busy ? "Sending..." : "Confirm payment"}
            </button>
          </form>
        </div>
      )}

      {confirmed && (
        <div style={{ position: "fixed", bottom: 20, left: "50%", transform: "translateX(-50%)", background: C.good, color: "#0e271f", padding: "10px 20px", borderRadius: 20, fontFamily: "'IBM Plex Sans', sans-serif", fontWeight: 600, fontSize: 13 }}>
          Paid {naira(confirmed.amount)} to {confirmed.to}
        </div>
      )}
    </div>
  );
}
