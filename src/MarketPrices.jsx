import React, { useCallback, useEffect, useState } from "react";
import { supabase } from "./supabaseClient";

const C = { bg: "#0e271f", panel: "#12352a", border: "#22503f", text: "#F2F7F4", muted: "#8FA79C", good: "#34D399", warn: "#E3B341", bad: "#E36658" };
const f = { fontFamily: "'IBM Plex Sans', sans-serif" };
const h = { fontFamily: "'Space Grotesk', sans-serif" };
const naira = (n) => `₦${Math.round(Number(n) || 0).toLocaleString()}`;
const COMMODITIES = ["maize", "rice", "sorghum", "millet", "beans", "soybeans", "cassava", "yam", "groundnut", "tomato", "pepper", "cattle", "goats", "sheep", "poultry", "eggs", "fish", "other"];
const UNITS = [["kg", "per kg"], ["bag", "per bag"], ["tonne", "per tonne"], ["head", "per animal or bird"], ["crate", "per crate"]];
const STATUS_TEXT = {
  user_reported: "Reported by one person, not yet checked",
  pending_verification: "Waiting to be checked",
  corroborated: "Other traders reported a similar price",
  transaction_supported: "Supported by confirmed sales",
  disputed: "Disputed",
};
const inp = { width: "100%", boxSizing: "border-box", padding: "11px 12px", borderRadius: 10, border: `1px solid ${C.border}`, background: C.bg, color: C.text, ...f, fontSize: 14 };
const lab = { ...f, fontSize: 12.5, color: C.muted, margin: "10px 0 4px" };

function unitText(u) { return u === "kg" ? "per kg" : u === "head" ? "per animal or bird" : "per crate"; }
function ago(t) {
  const d = Math.floor((Date.now() - new Date(t).getTime()) / 86400000);
  return d <= 0 ? "today" : d === 1 ? "1 day ago" : `${d} days ago`;
}
function Move({ label, v }) {
  if (v === null || v === undefined) return <span style={{ color: C.muted }}>{label}: not enough reports</span>;
  const up = Number(v) > 0;
  return <span style={{ color: Number(v) === 0 ? C.muted : up ? C.warn : C.good }}>{label}: {up ? "+" : ""}{v}%</span>;
}

export default function MarketPrices({ profileId, canSubmit }) {
  const [commodity, setCommodity] = useState("");
  const [state, setState] = useState("");
  const [intel, setIntel] = useState(null);
  const [supply, setSupply] = useState(null);
  const [overview, setOverview] = useState(null);
  const [mine, setMine] = useState([]);
  const [markets, setMarkets] = useState([]);
  const [error, setError] = useState("");
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState("");
  const [form, setForm] = useState({ commodity: "maize", variety: "", market: "", state: "", location: "", buy: "", sell: "", unit: "bag", pkg: "100", qty: "", qtyUnit: "bag", grade: "", date: new Date().toISOString().slice(0, 10) });
  const set = (k, v) => setForm(x => ({ ...x, [k]: v }));

  const load = useCallback(async () => {
    setError("");
    const args = { p_commodity: commodity || null, p_state: state.trim() || null };
    const [a, b, c] = await Promise.all([
      supabase.rpc("market_price_intelligence", { ...args, p_market: null }),
      supabase.rpc("market_supply_intelligence", args),
      supabase.rpc("market_overview"),
    ]);
    if (a.error) setError("Could not load prices."); else setIntel(a.data || []);
    if (!b.error) setSupply(b.data || []);
    if (!c.error) setOverview(c.data);
    if (canSubmit) {
      const { data } = await supabase.from("market_observations")
        .select("id,commodity,buy_price,sell_price,price_unit,package_kg,observed_at,status,outlier,state,market_id")
        .eq("profile_id", profileId).order("created_at", { ascending: false }).limit(8);
      setMine(data || []);
      const m = await supabase.rpc("market_list");
      if (!m.error) setMarkets(m.data || []);
    }
  }, [commodity, state, canSubmit, profileId]);
  useEffect(() => { load(); }, [load]);

  async function submit() {
    setError(""); setDone("");
    const buy = parseFloat(form.buy), sell = parseFloat(form.sell);
    if (!(buy > 0) && !(sell > 0)) { setError("Enter the buying price, the selling price, or both."); return; }
    if (!form.market.trim() || !form.state.trim()) { setError("Enter the market name and the state."); return; }
    setBusy(true);
    const qty = parseFloat(form.qty);
    const { data, error: e } = await supabase.rpc("submit_market_observation", {
      p_commodity: form.commodity, p_variety: form.variety, p_market: form.market, p_state: form.state, p_location: form.location,
      p_buy: buy > 0 ? buy : null, p_sell: sell > 0 ? sell : null, p_price_unit: form.unit,
      p_package_kg: (form.unit === "bag" || (qty > 0 && form.qtyUnit === "bag")) ? parseFloat(form.pkg) || null : null,
      p_qty: qty >= 0 && form.qty !== "" ? qty : null, p_qty_unit: form.qty !== "" ? form.qtyUnit : null,
      p_grade: form.grade, p_observed_at: new Date(form.date + "T12:00:00").toISOString(),
    });
    setBusy(false);
    if (e) { setError(e.message || "Could not save this price."); return; }
    setDone(data && data.outlier ? "Saved, but this price looks very different from others, so it is not counted yet." : "Saved. Thank you. It counts once at least 3 different people report for this market.");
    setForm(x => ({ ...x, buy: "", sell: "", qty: "", variety: "", grade: "" }));
    load();
  }

  const box = { background: C.panel, border: `1px solid ${C.border}`, borderRadius: 14, padding: "16px 18px", marginBottom: 18 };
  return (
    <div>
      <div style={box}>
        <div style={{ ...h, fontSize: 17, fontWeight: 700, color: C.text }}>Market prices</div>
        <div style={{ ...f, fontSize: 12.5, color: C.muted, margin: "4px 0 10px" }}>
          Prices reported by traders in each market. A price shows as current only when at least 3 different people reported it in the last 14 days. Reports are not verified until others report similar prices or confirmed sales support them.
        </div>
        {overview && (
          <div style={{ ...f, fontSize: 12.5, color: C.text, marginBottom: 10 }}>
            {overview.observations} reports, {overview.markets} markets, {overview.commodities} products, {overview.contributors} contributors, {overview.verified} checked by others.
          </div>
        )}
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          <select value={commodity} onChange={e => setCommodity(e.target.value)} style={{ ...inp, flex: "1 1 130px", width: "auto" }}>
            <option value="">All products</option>
            {COMMODITIES.map(c => <option key={c} value={c}>{c}</option>)}
          </select>
          <input value={state} onChange={e => setState(e.target.value)} placeholder="State, e.g. Kano" style={{ ...inp, flex: "1 1 130px", width: "auto" }} />
        </div>
        {error && <div style={{ color: C.bad, ...f, fontSize: 13, marginTop: 8 }}>{error}</div>}
      </div>

      {intel && intel.length === 0 && (
        <div style={{ ...box, ...f, fontSize: 13, color: C.muted }}>No price reports yet. {canSubmit ? "Add what you see in your market below." : "They appear when traders add them."}</div>
      )}
      {intel && intel.map((r, i) => (
        <div key={i} style={box}>
          <div style={{ ...h, fontSize: 15, fontWeight: 700, color: C.text }}>{r.commodity} in {r.market}, {r.state}</div>
          {r.sufficient ? (
            <>
              <div style={{ ...f, fontSize: 13.5, color: C.text, marginTop: 6 }}>
                {r.current_buy ? `Buying about ${naira(r.current_buy)} ${unitText(r.std_unit)}` : ""}{r.current_buy && r.current_sell ? ". " : ""}{r.current_sell ? `Selling about ${naira(r.current_sell)} ${unitText(r.std_unit)}` : ""}
              </div>
              {r.std_unit === "kg" && <div style={{ ...f, fontSize: 12.5, color: C.muted }}>About {naira((r.current_sell || r.current_buy) * 100)} for a 100 kg bag. Range {naira(r.low)} to {naira(r.high)} {unitText(r.std_unit)}.</div>}
              <div style={{ ...f, fontSize: 12, marginTop: 6, display: "flex", gap: 12, flexWrap: "wrap" }}>
                <Move label="7 days" v={r.move_7d} /><Move label="30 days" v={r.move_30d} /><Move label="90 days" v={r.move_90d} />
              </div>
            </>
          ) : (
            <div style={{ ...f, fontSize: 13, color: C.warn, marginTop: 6 }}>Not enough recent reports to show a price yet. {r.contributors} of 3 different people have reported in the last 14 days.</div>
          )}
          <div style={{ ...f, fontSize: 12, color: C.muted, marginTop: 6 }}>
            {r.obs_count} reports from {r.contributors} people in 14 days. Latest {ago(r.latest_at)}. Confidence: {r.confidence}.
          </div>
        </div>
      ))}

      {supply && supply.length > 0 && (
        <div style={box}>
          <div style={{ ...h, fontSize: 15, fontWeight: 700, color: C.text }}>Reported supply</div>
          <div style={{ ...f, fontSize: 12, color: C.muted, margin: "4px 0 8px" }}>What traders say is available. This is reported, not verified stock, and it is not past sales volume.</div>
          {supply.map((s, i) => (
            <div key={i} style={{ ...f, fontSize: 13, color: C.text, padding: "6px 0", borderTop: i ? `1px solid ${C.border}` : "none" }}>
              {s.commodity}, {s.market}, {s.state}: {Number(s.reported_kg_now).toLocaleString()} kg reported by {s.contributors} people. Trend: {s.trend}{s.change_pct !== null ? ` (${s.change_pct > 0 ? "+" : ""}${s.change_pct}%)` : ""}.
              {s.possible_shortage && <span style={{ color: C.warn }}> Possible shortage.</span>}
            </div>
          ))}
        </div>
      )}

      {canSubmit && (
        <div style={box}>
          <button onClick={() => setOpen(!open)} style={{ all: "unset", cursor: "pointer", display: "flex", width: "100%", alignItems: "center" }}>
            <div style={{ flex: 1 }}>
              <div style={{ ...h, fontSize: 16, fontWeight: 700, color: C.text }}>Add a price you saw</div>
              <div style={{ ...f, fontSize: 12.5, color: C.muted }}>Takes under a minute. Helps every trader in your market.</div>
            </div>
            <div style={{ ...f, fontSize: 12, color: C.good }}>{open ? "Close" : "Open"}</div>
          </button>
          {open && (
            <div>
              <div style={lab}>Product</div>
              <select value={form.commodity} onChange={e => set("commodity", e.target.value)} style={inp}>{COMMODITIES.map(c => <option key={c} value={c}>{c}</option>)}</select>
              <div style={lab}>Type or variety (optional, e.g. white maize)</div>
              <input value={form.variety} onChange={e => set("variety", e.target.value)} style={inp} />
              <div style={lab}>Market name</div>
              <input list="yl-markets" value={form.market} onChange={e => set("market", e.target.value)} placeholder="e.g. Dawanau" style={inp} />
              <datalist id="yl-markets">{markets.map((m, i) => <option key={i} value={m.name}>{m.state}</option>)}</datalist>
              <div style={lab}>State</div>
              <input value={form.state} onChange={e => set("state", e.target.value)} placeholder="e.g. Kano" style={inp} />
              <div style={lab}>Area or location in the market (optional)</div>
              <input value={form.location} onChange={e => set("location", e.target.value)} style={inp} />
              <div style={lab}>Price is quoted</div>
              <select value={form.unit} onChange={e => set("unit", e.target.value)} style={inp}>{UNITS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select>
              {(form.unit === "bag" || form.qtyUnit === "bag") && (<><div style={lab}>How many kg in one bag?</div><input type="number" value={form.pkg} onChange={e => set("pkg", e.target.value)} style={inp} /></>)}
              <div style={{ display: "flex", gap: 8 }}>
                <div style={{ flex: 1 }}><div style={lab}>Buying price (₦)</div><input type="number" value={form.buy} onChange={e => set("buy", e.target.value)} style={inp} /></div>
                <div style={{ flex: 1 }}><div style={lab}>Selling price (₦)</div><input type="number" value={form.sell} onChange={e => set("sell", e.target.value)} style={inp} /></div>
              </div>
              <div style={lab}>How much is available? (optional)</div>
              <div style={{ display: "flex", gap: 8 }}>
                <input type="number" value={form.qty} onChange={e => set("qty", e.target.value)} placeholder="Quantity" style={{ ...inp, flex: 1 }} />
                <select value={form.qtyUnit} onChange={e => set("qtyUnit", e.target.value)} style={{ ...inp, flex: 1 }}>{["kg", "bag", "tonne", "head", "crate"].map(u => <option key={u} value={u}>{u}</option>)}</select>
              </div>
              <div style={lab}>Quality or grade (optional)</div>
              <input value={form.grade} onChange={e => set("grade", e.target.value)} style={inp} />
              <div style={lab}>Date you saw it</div>
              <input type="date" value={form.date} onChange={e => set("date", e.target.value)} style={inp} />
              {done && <div style={{ color: C.good, ...f, fontSize: 13, marginTop: 10 }}>{done}</div>}
              <button onClick={submit} disabled={busy} style={{ width: "100%", marginTop: 14, padding: 12, borderRadius: 10, border: "none", background: C.good, color: "#0e271f", ...f, fontWeight: 700, fontSize: 14, cursor: "pointer", opacity: busy ? 0.6 : 1 }}>{busy ? "Saving..." : "Save this price"}</button>
            </div>
          )}
        </div>
      )}

      {canSubmit && mine.length > 0 && (
        <div style={box}>
          <div style={{ ...h, fontSize: 15, fontWeight: 700, color: C.text, marginBottom: 6 }}>Prices you added</div>
          {mine.map(m => (
            <div key={m.id} style={{ ...f, fontSize: 12.5, color: C.text, padding: "6px 0", borderTop: `1px solid ${C.border}` }}>
              {m.commodity}, {m.state}: {m.buy_price ? `buy ${naira(m.buy_price)}` : ""}{m.buy_price && m.sell_price ? ", " : ""}{m.sell_price ? `sell ${naira(m.sell_price)}` : ""} per {m.price_unit}{m.price_unit === "bag" && m.package_kg ? ` (${m.package_kg} kg)` : ""}, {String(m.observed_at).slice(0, 10)}.
              <div style={{ color: m.outlier ? C.warn : C.muted }}>{m.outlier ? "Not counted: this price looks very different from others." : STATUS_TEXT[m.status]}</div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
