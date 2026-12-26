import React, { useEffect, useState, useCallback } from "react";
import { supabase } from "./supabaseClient";

const C = { bg: "#0e271f", panel: "#12352a", border: "#22503f", text: "#F2F7F4", muted: "#8FA79C", good: "#34D399", warn: "#E3B341", bad: "#E36658" };
const font = "'IBM Plex Sans', sans-serif";
const head = "'Space Grotesk', sans-serif";
const naira = (n) => `₦${Math.round(Number(n) || 0).toLocaleString()}`;

const box = { background: C.panel, border: `1px solid ${C.border}`, borderRadius: 14, padding: "16px 18px", marginBottom: 16 };
const input = { width: "100%", padding: "9px 11px", borderRadius: 8, border: `1px solid ${C.border}`, background: C.bg, color: C.text, fontFamily: font, fontSize: 14 };
const btn = { padding: "8px 14px", borderRadius: 8, border: `1px solid ${C.border}`, background: "transparent", color: C.text, fontFamily: font, fontSize: 13, fontWeight: 600, cursor: "pointer" };

// Loan requests from traders that match this lender's rules.
export function LoanRequestsSection({ onOpenReport, onChanged }) {
  const [list, setList] = useState(null);
  const [msgFor, setMsgFor] = useState({});
  const [busyId, setBusyId] = useState(null);
  const [err, setErr] = useState("");

  const load = useCallback(async () => {
    const { data, error } = await supabase.rpc("lender_loan_requests");
    if (!error) setList(data || []);
  }, []);
  useEffect(() => { load(); }, [load]);

  async function respond(id, status) {
    setErr(""); setBusyId(id);
    const { error } = await supabase.rpc("lender_respond_loan_request", { p_request_id: id, p_status: status, p_message: msgFor[id] || "" });
    setBusyId(null);
    if (error) { setErr(error.message || "Could not send your answer."); return; }
    await load();
    if (onChanged) onChanged();
  }

  if (list === null) return null;

  return (
    <div style={box}>
      <div style={{ fontFamily: head, fontSize: 15, fontWeight: 700, color: C.text, marginBottom: 4 }}>Loan requests that match your rules</div>
      <div style={{ fontFamily: font, fontSize: 12.5, color: C.muted, marginBottom: 10 }}>
        Traders chose to share their verified report with matching lenders. Their name and phone appear only after you say you are interested.
      </div>
      {err && <div style={{ fontFamily: font, fontSize: 13, color: C.bad, marginBottom: 8 }}>{err}</div>}
      {list.length === 0 && <div style={{ fontFamily: font, fontSize: 13, color: C.muted }}>No matching requests right now.</div>}
      {list.map(r => (
        <div key={r.id} style={{ borderTop: `1px solid ${C.border}`, padding: "12px 0" }}>
          <div style={{ display: "flex", justifyContent: "space-between", flexWrap: "wrap", gap: 8 }}>
            <div style={{ fontFamily: head, fontSize: 18, fontWeight: 700, color: C.text }}>{naira(r.amount)} for {r.term_days} days</div>
            <div style={{ fontFamily: font, fontSize: 12, color: C.muted }}>{String(r.created_at).slice(0, 10)}</div>
          </div>
          <div style={{ fontFamily: font, fontSize: 13, color: C.muted, marginTop: 4, lineHeight: 1.6 }}>
            {r.purpose || "No purpose given"}. {(r.verticals || []).join(", ") || "Trader"}{r.state ? `, ${r.state}` : ""}.
            <br />
            Score {r.score ?? "not scored"}. {r.confirmed_sales} confirmed sales worth {naira(r.confirmed_value)}.
            {r.backing_amount > 0 && <span style={{ color: C.good }}> Backed by {naira(r.backing_amount)} that {r.backing_buyers} buyer{r.backing_buyers === 1 ? "" : "s"} confirmed they owe.</span>}
          </div>

          {r.my_status === "interested" && r.trader ? (
            <div style={{ marginTop: 8 }}>
              <div style={{ fontFamily: font, fontSize: 13, color: C.good, marginBottom: 6 }}>
                You are interested. Trader: {r.trader.name}, {r.trader.phone}
              </div>
              <button style={btn} onClick={() => onOpenReport(r.trader.id)}>View full report</button>
            </div>
          ) : r.my_status === "declined" ? (
            <div style={{ fontFamily: font, fontSize: 13, color: C.muted, marginTop: 8 }}>You declined this request.</div>
          ) : (
            <div style={{ marginTop: 8 }}>
              <input style={{ ...input, marginBottom: 8 }} placeholder="Message to the trader (optional)" value={msgFor[r.id] || ""}
                onChange={e => setMsgFor({ ...msgFor, [r.id]: e.target.value })} />
              <div style={{ display: "flex", gap: 8 }}>
                <button disabled={busyId === r.id} style={{ ...btn, background: C.good, color: "#0e271f", borderColor: C.good }} onClick={() => respond(r.id, "interested")}>I am interested</button>
                <button disabled={busyId === r.id} style={btn} onClick={() => respond(r.id, "declined")}>Decline</button>
              </div>
            </div>
          )}
        </div>
      ))}
    </div>
  );
}

const VERTS = [["grain", "Grain"], ["livestock", "Livestock"], ["services", "Services"]];

// The rules that decide which requests a lender sees.
export function CriteriaCard() {
  const [c, setC] = useState(null);
  const [saved, setSaved] = useState("");
  const [err, setErr] = useState("");

  useEffect(() => {
    supabase.rpc("lender_get_criteria").then(({ data }) => {
      if (!data) return;
      setC({
        min_score: data.min_score ?? "", min_confirmed: data.min_confirmed ?? "", min_amount: data.min_amount ?? "",
        max_amount: data.max_amount ?? "", max_days: data.max_days ?? "", verticals: data.verticals || [],
        states: (data.states || []).join(", "), accepting: data.accepting !== false,
      });
    });
  }, []);

  if (!c) return null;
  const set = (k, v) => { setC({ ...c, [k]: v }); setSaved(""); };

  async function save() {
    setErr("");
    const { error } = await supabase.rpc("lender_set_criteria", { p: {
      min_score: String(c.min_score), min_confirmed: String(c.min_confirmed), min_amount: String(c.min_amount),
      max_amount: String(c.max_amount), max_days: String(c.max_days), verticals: c.verticals,
      states: c.states.split(",").map(s => s.trim()).filter(Boolean), accepting: c.accepting,
    } });
    if (error) { setErr("Could not save. Try again."); return; }
    setSaved("Saved. Your inbox now uses these rules.");
  }

  const field = (label, key, ph) => (
    <div style={{ flex: "1 1 150px" }}>
      <div style={{ fontFamily: font, fontSize: 12, color: C.muted, marginBottom: 4 }}>{label}</div>
      <input type="number" style={input} value={c[key]} placeholder={ph} onChange={e => set(key, e.target.value)} />
    </div>
  );

  return (
    <div style={box}>
      <div style={{ fontFamily: head, fontSize: 15, fontWeight: 700, color: C.text, marginBottom: 4 }}>Your lending rules</div>
      <div style={{ fontFamily: font, fontSize: 12.5, color: C.muted, marginBottom: 12 }}>Leave a box empty for no limit. Only requests that fit these rules reach you.</div>
      <div style={{ display: "flex", gap: 10, flexWrap: "wrap", marginBottom: 10 }}>
        {field("Smallest loan (₦)", "min_amount", "e.g. 100000")}
        {field("Largest loan (₦)", "max_amount", "e.g. 1000000")}
        {field("Longest term (days)", "max_days", "e.g. 90")}
        {field("Lowest score", "min_score", "e.g. 550")}
        {field("Fewest confirmed sales", "min_confirmed", "e.g. 5")}
      </div>
      <div style={{ fontFamily: font, fontSize: 12, color: C.muted, marginBottom: 4 }}>Trade types (none ticked means all)</div>
      <div style={{ display: "flex", gap: 8, marginBottom: 10 }}>
        {VERTS.map(([k, lab]) => {
          const on = c.verticals.includes(k);
          return <button key={k} onClick={() => set("verticals", on ? c.verticals.filter(x => x !== k) : c.verticals.concat(k))}
            style={{ ...btn, background: on ? C.good : "transparent", color: on ? "#0e271f" : C.muted, borderColor: on ? C.good : C.border }}>{lab}</button>;
        })}
      </div>
      <div style={{ fontFamily: font, fontSize: 12, color: C.muted, marginBottom: 4 }}>States you lend in, separated by commas (empty means all)</div>
      <input style={{ ...input, marginBottom: 10 }} value={c.states} placeholder="e.g. Lagos, Kano, Plateau" onChange={e => set("states", e.target.value)} />
      <label style={{ fontFamily: font, fontSize: 13, color: C.text, display: "flex", gap: 8, alignItems: "center", marginBottom: 12 }}>
        <input type="checkbox" checked={c.accepting} onChange={e => set("accepting", e.target.checked)} /> I am accepting new requests
      </label>
      {err && <div style={{ fontFamily: font, fontSize: 13, color: C.bad, marginBottom: 8 }}>{err}</div>}
      {saved && <div style={{ fontFamily: font, fontSize: 13, color: C.good, marginBottom: 8 }}>{saved}</div>}
      <button onClick={save} style={{ ...btn, background: C.good, color: "#0e271f", borderColor: C.good }}>Save rules</button>
    </div>
  );
}
