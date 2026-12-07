import React, { useEffect, useState } from "react";
import { Layers, Plus, X } from "lucide-react";
import { supabase } from "./supabaseClient";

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
const naira = (n) => `₦${Number(n || 0).toLocaleString()}`;

// Poultry shortcut and other common starting points. Anything else can be typed.
const PRESETS = [
  { label: "Broilers", vertical: "poultry", unit: "birds" },
  { label: "Layers", vertical: "poultry", unit: "birds" },
  { label: "Cattle", vertical: "livestock", unit: "head" },
  { label: "Goats", vertical: "livestock", unit: "head" },
  { label: "Fish", vertical: "fish", unit: "kg" },
  { label: "Maize", vertical: "grain", unit: "bags" },
  { label: "Rice", vertical: "grain", unit: "bags" },
  { label: "Other", vertical: "other", unit: "units" },
];

const EVENTS = [
  { key: "stock_added", label: "Added stock", qty: true, amt: false },
  { key: "loss", label: "Lost or died", qty: true, amt: false },
  { key: "sale", label: "Sold", qty: true, amt: true },
  { key: "cost", label: "Cost (feed, drugs, labour)", qty: false, amt: true },
];

const input = { width: "100%", padding: "10px 12px", borderRadius: 10, border: `1px solid ${C.border}`, background: C.bg, color: C.text, fontFamily: font, fontSize: 15, marginBottom: 10 };
const lbl = { fontFamily: font, fontSize: 12.5, color: C.muted, marginBottom: 4 };

export default function Batches({ profileId }) {
  const [batches, setBatches] = useState(null);
  const [showNew, setShowNew] = useState(false);
  const [preset, setPreset] = useState(PRESETS[0]);
  const [commodity, setCommodity] = useState("Broilers");
  const [name, setName] = useState("");
  const [qty, setQty] = useState("");
  const [unit, setUnit] = useState("birds");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const [openEvent, setOpenEvent] = useState(null); // { batchId, type }
  const [evQty, setEvQty] = useState("");
  const [evAmt, setEvAmt] = useState("");

  async function load() {
    const { data } = await supabase.rpc("my_batches");
    setBatches(data || []);
  }
  useEffect(() => { load(); }, []);

  function pick(p) {
    setPreset(p);
    setCommodity(p.label === "Other" ? "" : p.label);
    setUnit(p.unit);
  }

  async function createBatch(e) {
    e.preventDefault(); setErr("");
    const q = Number(qty);
    if (!commodity.trim() || !name.trim() || !(q >= 0) || qty === "") { setErr("Fill the name, what it is and how many."); return; }
    setBusy(true);
    const { error } = await supabase.from("batches").insert({
      profile_id: profileId, vertical: preset.vertical, commodity: commodity.trim(),
      name: name.trim(), quantity_start: q, unit: unit.trim() || "units",
    });
    setBusy(false);
    if (error) { setErr("Could not save. Check the details and try again."); return; }
    setShowNew(false); setName(""); setQty("");
    load();
  }

  async function addEvent(e, b, type) {
    e.preventDefault(); setErr("");
    const spec = EVENTS.find(x => x.key === type);
    const row = { batch_id: b.id, profile_id: profileId, event_type: type };
    if (spec.qty) { if (evQty === "" || Number(evQty) < 0) { setErr("Enter how many."); return; } row.quantity = Number(evQty); }
    if (spec.amt) { if (evAmt === "" || Number(evAmt) < 0) { setErr("Enter the amount in naira."); return; } row.amount = Number(evAmt); }
    setBusy(true);
    const { error } = await supabase.from("batch_events").insert(row);
    setBusy(false);
    if (error) { setErr("Could not save. Try again."); return; }
    setOpenEvent(null); setEvQty(""); setEvAmt("");
    load();
  }

  async function closeBatch(b) {
    await supabase.from("batches").update({ status: b.status === "open" ? "closed" : "open" }).eq("id", b.id);
    load();
  }

  const card = { background: C.panel, border: `1px solid ${C.border}`, borderRadius: 14, padding: "16px 18px", marginBottom: 18 };
  const btn = (primary) => ({ padding: "8px 12px", borderRadius: 8, cursor: "pointer", fontFamily: font, fontSize: 12.5, fontWeight: 700, border: `1px solid ${primary ? C.good : C.border}`, background: primary ? C.good : "transparent", color: primary ? "#0e271f" : C.text });

  if (batches === null) return null;

  return (
    <div style={card}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 6 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <Layers size={20} color={C.good} />
          <span style={{ fontFamily: head, fontSize: 15, fontWeight: 700, color: C.text }}>Stock and harvest batches</span>
        </div>
        <button onClick={() => setShowNew(true)} style={btn(true)}><Plus size={13} style={{ verticalAlign: "middle" }} /> New batch</button>
      </div>
      <div style={{ fontFamily: font, fontSize: 12.5, color: C.muted, lineHeight: 1.5, marginBottom: 8 }}>
        Track any stock: chickens, cattle, fish, grain. Lenders can see your batch numbers if you share with them. They do not change your score, because they are reported by you.
      </div>
      {err && !showNew && <div style={{ color: C.bad, fontFamily: font, fontSize: 13, marginBottom: 8 }}>{err}</div>}
      {batches.length === 0 && <div style={{ fontFamily: font, fontSize: 13, color: C.muted }}>No batches yet. Tap New batch to start one.</div>}

      {batches.map(b => (
        <div key={b.id} style={{ borderTop: `1px solid ${C.border}`, padding: "12px 0" }}>
          <div style={{ display: "flex", justifyContent: "space-between", fontFamily: font, fontSize: 14, color: C.text }}>
            <span><b>{b.name}</b> <span style={{ color: C.muted }}>{b.commodity}</span></span>
            <span style={{ color: b.status === "open" ? C.good : C.muted, fontWeight: 700 }}>{b.status}</span>
          </div>
          <div style={{ fontFamily: font, fontSize: 12.5, color: C.muted, margin: "4px 0 8px", lineHeight: 1.6 }}>
            Now {Number(b.current_quantity)} {b.unit} (started {Number(b.quantity_start)})<br />
            Lost {Number(b.lost)}{b.loss_rate_pct !== null ? ` (${b.loss_rate_pct}%)` : ""} | Sold {Number(b.sold)}<br />
            Costs {naira(b.costs)} | Revenue {naira(b.revenue)} | <span style={{ color: b.margin >= 0 ? C.good : C.bad }}>Margin {naira(b.margin)}</span>
          </div>
          {b.status === "open" && (
            <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
              {EVENTS.map(ev => (
                <button key={ev.key} onClick={() => { setOpenEvent({ batchId: b.id, type: ev.key }); setEvQty(""); setEvAmt(""); setErr(""); }} style={btn(false)}>{ev.label}</button>
              ))}
            </div>
          )}
          {openEvent && openEvent.batchId === b.id && (() => {
            const spec = EVENTS.find(x => x.key === openEvent.type);
            return (
              <form onSubmit={(e) => addEvent(e, b, openEvent.type)} style={{ marginTop: 10 }}>
                {spec.qty && <input style={input} type="number" min="0" placeholder={`How many ${b.unit}`} value={evQty} onChange={e => setEvQty(e.target.value)} />}
                {spec.amt && <input style={input} type="number" min="0" placeholder="Amount in naira" value={evAmt} onChange={e => setEvAmt(e.target.value)} />}
                {err && <div style={{ color: C.bad, fontFamily: font, fontSize: 13, marginBottom: 8 }}>{err}</div>}
                <button type="submit" disabled={busy} style={btn(true)}>Save {spec.label.toLowerCase()}</button>
              </form>
            );
          })()}
          <div style={{ marginTop: 8 }}>
            <button onClick={() => closeBatch(b)} style={{ ...btn(false), fontSize: 11.5 }}>{b.status === "open" ? "Close batch" : "Reopen batch"}</button>
          </div>
        </div>
      ))}

      {showNew && (
        <div style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,0.6)", display: "flex", alignItems: "flex-end", zIndex: 50 }}>
          <form onSubmit={createBatch} style={{ background: C.panel, width: "100%", maxHeight: "90vh", overflowY: "auto", borderRadius: "20px 20px 0 0", padding: 20 }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 14 }}>
              <span style={{ fontFamily: head, fontSize: 17, fontWeight: 700, color: C.text }}>New batch</span>
              <button type="button" onClick={() => setShowNew(false)} style={{ background: "none", border: "none", cursor: "pointer" }}><X size={22} color={C.muted} /></button>
            </div>
            <div style={lbl}>What is it?</div>
            <div style={{ display: "flex", flexWrap: "wrap", gap: 6, marginBottom: 10 }}>
              {PRESETS.map(p => (
                <button type="button" key={p.label} onClick={() => pick(p)} style={{ ...btn(preset.label === p.label), fontWeight: 600 }}>{p.label}</button>
              ))}
            </div>
            {preset.label === "Other" && (
              <input style={input} placeholder="Type the commodity, e.g. Soya beans" value={commodity} onChange={e => setCommodity(e.target.value)} />
            )}
            <div style={lbl}>Give this batch a name</div>
            <input style={input} placeholder="e.g. December broilers" value={name} onChange={e => setName(e.target.value)} />
            <div style={{ display: "flex", gap: 10 }}>
              <div style={{ flex: 1 }}>
                <div style={lbl}>How many at the start</div>
                <input style={input} type="number" min="0" value={qty} onChange={e => setQty(e.target.value)} />
              </div>
              <div style={{ flex: 1 }}>
                <div style={lbl}>Unit</div>
                <input style={input} value={unit} onChange={e => setUnit(e.target.value)} placeholder="birds, bags, kg" />
              </div>
            </div>
            {err && <div style={{ color: C.bad, fontFamily: font, fontSize: 13, marginBottom: 8 }}>{err}</div>}
            <button type="submit" disabled={busy} style={{ width: "100%", padding: 14, borderRadius: 12, border: "none", background: busy ? C.border : C.good, color: busy ? C.muted : "#0e271f", fontFamily: head, fontSize: 15, fontWeight: 700, cursor: "pointer" }}>
              {busy ? "Saving..." : "Start batch"}
            </button>
          </form>
        </div>
      )}
    </div>
  );
}
