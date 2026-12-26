import React, { useEffect, useState } from "react";
import { Network, Send } from "lucide-react";
import { supabase } from "./supabaseClient";

const C = { bg: "#0e271f", panel: "#12352a", border: "#22503f", text: "#F2F7F4", muted: "#8FA79C", good: "#34D399", warn: "#E3B341", bad: "#E36658" };
const f = { fontFamily: "'IBM Plex Sans', sans-serif" };
const h = { fontFamily: "'Space Grotesk', sans-serif" };
const naira = (n) => `₦${Math.round(Number(n) || 0).toLocaleString()}`;
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const dlabel = (d) => { if (!d) return ""; const [y, m, dd] = String(d).slice(0, 10).split("-"); return `${Number(dd)} ${MONTHS[Number(m) - 1]} ${y}`; };
const daysSince = (d) => Math.floor((Date.now() - new Date(String(d).slice(0, 10) + "T00:00:00Z").getTime()) / 86400000);

// My Trade Network: the buyers and suppliers a trader has recorded, and which trades
// the other side has also recorded on Yieldline. Matching never shows the other side's figures.
export default function TradeNetworkCard({ refreshKey }) {
  const [data, setData] = useState(null);
  const [tab, setTab] = useState("buyers");
  const [showAll, setShowAll] = useState(false);

  useEffect(() => {
    let live = true;
    supabase.rpc("my_trade_network").then(({ data: d, error }) => { if (live && !error && d) setData(d); });
    return () => { live = false; };
  }, [refreshKey]);

  if (!data) return null;
  const sum = data.summary || {};
  const parties = (data.parties || []).filter(p => (tab === "buyers" ? p.is_buyer : p.is_supplier));
  const shown = showAll ? parties : parties.slice(0, 6);

  function invite() {
    const text = `I record my trades on Yieldline so my business history counts with lenders. When you record our trade on Yieldline too, the app matches both records and verifies it for both of us. Join here: ${window.location.origin}`;
    window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, "_blank");
  }

  const chip = (on) => ({
    padding: "6px 12px", borderRadius: 8, fontSize: 12.5, cursor: "pointer", ...f, fontWeight: 600,
    border: `1px solid ${on ? C.good : C.border}`, background: on ? C.good : "transparent", color: on ? "#0e271f" : C.muted,
  });

  return (
    <div style={{ background: C.panel, border: `1px solid ${C.border}`, borderRadius: 14, padding: "16px 18px" }}>
      <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 4 }}>
        <Network size={20} color={C.good} />
        <span style={{ ...h, fontSize: 15, fontWeight: 700, color: C.text }}>My Trade Network</span>
      </div>
      <div style={{ ...f, fontSize: 12.5, color: C.muted, lineHeight: 1.5, marginBottom: 10 }}>
        {sum.buyers || 0} buyer{sum.buyers === 1 ? "" : "s"} and {sum.suppliers || 0} supplier{sum.suppliers === 1 ? "" : "s"}.
        {" "}{sum.matched_trades || 0} trade{sum.matched_trades === 1 ? "" : "s"} matched by both sides.
        {sum.mismatched_trades > 0 && <span style={{ color: C.warn }}> {sum.mismatched_trades} recorded differently by the other side.</span>}
      </div>

      <div style={{ display: "flex", gap: 6, marginBottom: 10 }}>
        <button style={chip(tab === "buyers")} onClick={() => { setTab("buyers"); setShowAll(false); }}>Buyers</button>
        <button style={chip(tab === "suppliers")} onClick={() => { setTab("suppliers"); setShowAll(false); }}>Suppliers</button>
      </div>

      {parties.length === 0 && (
        <div style={{ ...f, fontSize: 13, color: C.muted }}>
          {tab === "buyers" ? "No buyers yet. Add the buyer's name and phone when you record a sale." : "No suppliers yet. Record a stock purchase with the supplier's name and phone."}
        </div>
      )}

      {shown.map(p => {
        const count = tab === "buyers" ? p.sales_count : p.purchases_count;
        const value = tab === "buyers" ? p.sold_value : p.bought_value;
        const quiet = daysSince(p.last_trade) > 60;
        return (
          <div key={p.key} style={{ borderTop: `1px solid ${C.border}`, padding: "10px 0" }}>
            <div style={{ display: "flex", justifyContent: "space-between", gap: 8 }}>
              <div style={{ minWidth: 0 }}>
                <div style={{ ...f, fontSize: 14, fontWeight: 600, color: C.text }}>{p.name || p.phone || "Unnamed"}</div>
                <div style={{ ...f, fontSize: 12, color: C.muted }}>
                  {count} trade{count === 1 ? "" : "s"}. Last {dlabel(p.last_trade)}. {quiet ? "Quiet for over 2 months." : "Active."}
                </div>
              </div>
              <div style={{ ...h, fontSize: 15, fontWeight: 700, color: C.text, whiteSpace: "nowrap" }}>{naira(value)}</div>
            </div>
            <div style={{ display: "flex", flexWrap: "wrap", gap: 6, marginTop: 6 }}>
              {p.matched > 0 && <span style={{ ...f, fontSize: 11.5, color: C.good, border: `1px solid ${C.good}`, borderRadius: 10, padding: "1px 8px" }}>{p.matched} matched by both sides</span>}
              {p.mismatches > 0 && <span style={{ ...f, fontSize: 11.5, color: C.warn, border: `1px solid ${C.warn}`, borderRadius: 10, padding: "1px 8px" }}>{p.mismatches} recorded differently</span>}
              {tab === "buyers" && p.owed > 0 && <span style={{ ...f, fontSize: 11.5, color: C.warn, border: `1px solid ${C.warn}`, borderRadius: 10, padding: "1px 8px" }}>Owes {naira(p.owed)}</span>}
              {p.confirmed_trades > 0 && <span style={{ ...f, fontSize: 11.5, color: C.muted, border: `1px solid ${C.border}`, borderRadius: 10, padding: "1px 8px" }}>{p.confirmed_trades} confirmed</span>}
            </div>
            {p.mismatches > 0 && (
              <div style={{ ...f, fontSize: 12, color: C.warn, marginTop: 6, lineHeight: 1.4 }}>
                The other side recorded a trade with you around the same date, but the amount or quantity is different. Check the details with them. Their figures are not shown to you.
              </div>
            )}
          </div>
        );
      })}

      {parties.length > 6 && (
        <button onClick={() => setShowAll(!showAll)} style={{ ...f, marginTop: 6, background: "transparent", border: "none", color: C.good, fontSize: 13, fontWeight: 600, cursor: "pointer" }}>
          {showAll ? "Show fewer" : `Show all ${parties.length}`}
        </button>
      )}

      <div style={{ ...f, fontSize: 12, color: C.muted, lineHeight: 1.5, marginTop: 10, paddingTop: 10, borderTop: `1px solid ${C.border}` }}>
        When the person you traded with also records the trade on Yieldline, naming your phone number, the app matches both records automatically. A match needs the same amount and a date within 3 days. It is stronger proof than one side alone, but it does not prove delivery or payment.
      </div>
      <button onClick={invite} style={{
        marginTop: 10, display: "inline-flex", alignItems: "center", gap: 6, padding: "8px 14px", borderRadius: 8,
        border: `1px solid ${C.border}`, background: "transparent", color: C.text, ...f, fontSize: 13, fontWeight: 600, cursor: "pointer" }}>
        <Send size={14} /> Invite a buyer or supplier on WhatsApp
      </button>
    </div>
  );
}
