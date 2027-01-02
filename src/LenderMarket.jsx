import React, { useEffect, useState } from "react";
import { supabase } from "./supabaseClient";

const C = { bg: "#0e271f", panel: "#12352a", border: "#22503f", text: "#F2F7F4", muted: "#8FA79C", good: "#34D399", warn: "#E3B341", bad: "#E36658" };
const f = { fontFamily: "'IBM Plex Sans', sans-serif" };
const h = { fontFamily: "'Space Grotesk', sans-serif" };
const naira = (n) => `₦${Math.round(Number(n) || 0).toLocaleString()}`;
const COMMODITIES = ["maize", "rice", "sorghum", "millet", "beans", "soybeans", "cassava", "yam", "groundnut", "tomato", "pepper", "cattle", "goats", "sheep", "poultry", "eggs", "fish", "other"];
const inp = { padding: "9px 10px", borderRadius: 8, border: `1px solid ${C.border}`, background: C.bg, color: C.text, ...f, fontSize: 13, minWidth: 0 };
const th = { padding: "6px 8px", borderBottom: `1px solid ${C.border}`, textAlign: "left", color: C.muted };
const td = { padding: "6px 8px", borderBottom: `1px solid ${C.border}` };

export default function LenderMarket({ lender }) {
  const [tab, setTab] = useState("supply");
  const [commodity, setCommodity] = useState("");
  const [state, setState] = useState("");
  const [minQty, setMinQty] = useState("");
  const [supply, setSupply] = useState(null);
  const [prices, setPrices] = useState(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function run() {
    setBusy(true); setError("");
    if (tab === "supply") {
      const { data, error: e } = await supabase.rpc("lender_supplier_capacity", { p_commodity: commodity || null, p_state: state.trim() || null, p_min_qty: parseFloat(minQty) > 0 ? parseFloat(minQty) : 0 });
      if (e) setError("Could not load this list."); else setSupply(data || []);
    } else {
      const { data, error: e } = await supabase.rpc("lender_price_index", { p_commodity: commodity || null, p_state: state.trim() || null });
      if (e) setError("Could not load this list."); else setPrices(data || []);
    }
    setBusy(false);
  }
  useEffect(() => { setError(""); }, [tab]);

  const isAgg = lender && lender.institution_type === "aggregator";
  const tabBtn = (k, lab) => (
    <button onClick={() => setTab(k)} style={{ padding: "8px 14px", borderRadius: 8, border: `1px solid ${tab === k ? C.good : C.border}`, background: tab === k ? C.good : "transparent", color: tab === k ? "#0e271f" : C.muted, ...f, fontWeight: 700, fontSize: 13, cursor: "pointer" }}>{lab}</button>
  );

  return (
    <div style={{ background: C.panel, border: `1px solid ${C.border}`, borderRadius: 14, padding: "16px 18px", marginBottom: 18 }}>
      <div style={{ ...h, fontSize: 16, fontWeight: 700, color: C.text }}>{isAgg ? "Find suppliers" : "Market intelligence"}</div>
      <div style={{ ...f, fontSize: 12.5, color: C.muted, margin: "4px 0 12px" }}>
        Built from sales that the other side confirmed in the last 90 days, from traders who agreed to share. {tab === "prices" ? "Prices appear only when at least 5 different traders are behind them." : "Suppliers are shown by code. Only traders who agreed to share anonymous statistics appear."}
      </div>
      <div style={{ display: "flex", gap: 8, marginBottom: 12 }}>{tabBtn("supply", "Supplier capacity")}{tabBtn("prices", "Price index")}</div>
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 10 }}>
        <select value={commodity} onChange={e => setCommodity(e.target.value)} style={{ ...inp, flex: "1 1 130px" }}>
          <option value="">All products</option>
          {COMMODITIES.map(c => <option key={c} value={c}>{c}</option>)}
        </select>
        <input value={state} onChange={e => setState(e.target.value)} placeholder="State, e.g. Kano" style={{ ...inp, flex: "1 1 130px" }} />
        {tab === "supply" && <input type="number" value={minQty} onChange={e => setMinQty(e.target.value)} placeholder="Minimum quantity (90 days)" style={{ ...inp, flex: "1 1 170px" }} />}
        <button onClick={run} disabled={busy} style={{ padding: "9px 16px", borderRadius: 8, border: "none", background: C.good, color: "#0e271f", ...f, fontWeight: 700, fontSize: 13, cursor: "pointer" }}>{busy ? "Loading..." : "Show"}</button>
      </div>
      {error && <div style={{ color: C.bad, ...f, fontSize: 13 }}>{error}</div>}
      <div style={{ overflowX: "auto" }}>
        {tab === "supply" && supply && (
          <table style={{ width: "100%", borderCollapse: "collapse", ...f, fontSize: 12.5, color: C.text }}>
            <thead><tr>{["Trader", "State", "Product", "Confirmed quantity", "Sales", "Last sale", "Score"].map(x => <th key={x} style={th}>{x}</th>)}</tr></thead>
            <tbody>
              {supply.map((r, i) => (
                <tr key={i}>
                  <td style={td}>{r.display_name}</td><td style={td}>{r.state || ""}</td><td style={td}>{r.commodity}</td>
                  <td style={td}>{Number(r.qty_90d).toLocaleString()} {r.unit}</td><td style={td}>{r.confirmed_sales}</td><td style={td}>{r.last_sale}</td><td style={td}>{r.score || "None"}</td>
                </tr>
              ))}
              {supply.length === 0 && <tr><td style={td} colSpan={7}>No traders match yet.</td></tr>}
            </tbody>
          </table>
        )}
        {tab === "prices" && prices && (
          <table style={{ width: "100%", borderCollapse: "collapse", ...f, fontSize: 12.5, color: C.text }}>
            <thead><tr>{["Product", "State", "Typical price", "Range", "Traders", "Trades"].map(x => <th key={x} style={th}>{x}</th>)}</tr></thead>
            <tbody>
              {prices.map((r, i) => (
                <tr key={i}>
                  <td style={td}>{r.commodity}</td><td style={td}>{r.state || ""}</td>
                  <td style={td}>{naira(r.median_unit_price)} per {String(r.unit).replace(/s$/, "")}</td>
                  <td style={td}>{naira(r.low)} to {naira(r.high)}</td><td style={td}>{r.traders}</td><td style={td}>{r.trades}</td>
                </tr>
              ))}
              {prices.length === 0 && <tr><td style={td} colSpan={6}>Not enough traders yet. A group needs at least 5 to be shown.</td></tr>}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
