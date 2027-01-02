import React, { useEffect, useState } from "react";
import { ShieldCheck, Eye } from "lucide-react";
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

const ACTION_TEXT = {
  portfolio_summary_viewed: "saw a summary of your profile",
  report_viewed: "opened your full report",
  report_exported: "downloaded your report",
  loan_recorded: "recorded a loan for you",
  repayment_recorded: "recorded a repayment from you",
  loan_status_set: "changed the status of one of your loans",
  access_requested: "asked for permission to see your data",
  access_granted: "You allowed access for",
  access_declined: "You said no to",
  access_revoked: "You stopped sharing with",
  trade_confirmed: "A buyer confirmed one of your trades",
  trade_disputed: "A buyer said one of your trades is not correct",
  reference_confirmed: "A trade reference confirmed",
  reference_declined: "A trade reference declined",
  loan_request_created: "You sent a loan request",
  loan_request_cancelled: "You cancelled a loan request",
  loan_request_interested: "A lender said they are interested in your loan request",
  passport_created: "You created a Trade Passport link",
  passport_revoked: "You turned off your Trade Passport link",
  record_status_set: "Yieldline staff updated the check on one of your records",
};

const label = (a) => ACTION_TEXT[a] || String(a).replace(/_/g, " ");

function describe(row) {
  const who = row.lender_name || "";
  if (row.actor_type === "lender") return `${who} ${label(row.action)}`;
  if (row.actor_type === "trader") return `${label(row.action)} ${who}`;
  return label(row.action);
}

function fmt(ts) {
  try { return new Date(ts).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" }); }
  catch (e) { return ""; }
}

export default function ConsentCenter() {
  const [access, setAccess] = useState([]);
  const [log, setLog] = useState([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState(null);
  const [error, setError] = useState("");
  const [agg, setAgg] = useState(false);
  const [aggBusy, setAggBusy] = useState(false);

  async function toggleAgg() {
    setAggBusy(true); setError("");
    const next = !agg;
    const { data, error: e } = await supabase.rpc("set_aggregate_consent", { p_allow: next });
    setAggBusy(false);
    if (e || !data?.ok) { setError("Could not save your choice. Try again."); return; }
    setAgg(next);
  }

  async function load() {
    supabase.rpc("my_aggregate_consent").then(({ data }) => setAgg(data === true));
    const [{ data: a }, { data: l }] = await Promise.all([
      supabase.rpc("my_lender_access"),
      supabase.rpc("my_audit_log", { p_limit: 40 }),
    ]);
    setAccess(a || []);
    setLog(l || []);
    setLoading(false);
  }
  useEffect(() => { load(); }, []);

  async function respond(id, allow) {
    setBusyId(id); setError("");
    const { data, error: e } = await supabase.rpc("respond_to_access_request", { p_access_id: id, p_allow: allow });
    setBusyId(null);
    if (e || !data?.ok) { setError("Could not save your answer. Try again."); return; }
    load();
  }

  async function stop(id) {
    setBusyId(id); setError("");
    const { data, error: e } = await supabase.rpc("revoke_lender_access", { p_access_id: id });
    setBusyId(null);
    if (e || !data?.ok) { setError("Could not stop sharing. Try again."); return; }
    load();
  }

  const requests = access.filter(a => a.status === "requested");
  const active = access.filter(a => a.status === "active");
  const past = access.filter(a => a.status === "revoked" || a.status === "declined");

  const card = { background: C.panel, border: `1px solid ${C.border}`, borderRadius: 14, padding: "16px 18px", marginBottom: 18 };
  const heading = { fontFamily: "'Space Grotesk', sans-serif", fontSize: 15, fontWeight: 700, color: C.text, marginBottom: 8 };
  const body = { fontFamily: "'IBM Plex Sans', sans-serif", fontSize: 13, color: C.muted, lineHeight: 1.5 };
  const btn = (primary) => ({
    padding: "8px 14px", borderRadius: 8, cursor: "pointer", fontFamily: "'IBM Plex Sans', sans-serif", fontSize: 13, fontWeight: 700,
    border: `1px solid ${primary ? C.good : C.border}`, background: primary ? C.good : "transparent", color: primary ? "#0e271f" : C.text,
  });

  if (loading) return <div style={{ ...body, textAlign: "center", padding: 20 }}>Loading...</div>;

  return (
    <div>
      <div style={card}>
        <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 6 }}>
          <ShieldCheck size={20} color={C.good} />
          <span style={heading}>Your data, your decision</span>
        </div>
        <div style={body}>
          Banks and lenders can only see your score and trade records after you say yes. You can stop sharing at any time, and every time a lender looks at your data it is written down below.
        </div>
      </div>

      {error && <div style={{ color: C.bad, fontFamily: "'IBM Plex Sans', sans-serif", fontSize: 13, marginBottom: 12 }}>{error}</div>}

      {requests.length > 0 && (
        <div style={{ ...card, borderColor: C.warn }}>
          <div style={heading}>Waiting for your answer</div>
          {requests.map(a => (
            <div key={a.access_id} style={{ padding: "10px 0", borderBottom: `1px solid ${C.border}` }}>
              <div style={{ ...body, color: C.text }}>
                <b>{a.lender_name}</b> wants to see your Yieldline score and trade records.
              </div>
              <div style={{ display: "flex", gap: 8, marginTop: 10 }}>
                <button disabled={busyId === a.access_id} onClick={() => respond(a.access_id, true)} style={btn(true)}>Allow</button>
                <button disabled={busyId === a.access_id} onClick={() => respond(a.access_id, false)} style={btn(false)}>No</button>
              </div>
            </div>
          ))}
        </div>
      )}

      <div style={card}>
        <div style={heading}>Help improve Yieldline (optional)</div>
        <div style={body}>
          If you agree, we may use your trade records in combined statistics, for example how much maize is traded in a region. Your name, phone number and your buyers' details are removed first, and nobody can tell the figures came from you. This is separate from lenders. It is off unless you turn it on, and you can turn it off at any time.
        </div>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginTop: 12 }}>
          <span style={{ ...body, color: C.text, fontWeight: 600 }}>{agg ? "On: you agreed" : "Off"}</span>
          <button disabled={aggBusy} onClick={toggleAgg} style={btn(!agg)}>{agg ? "Turn off" : "Turn on"}</button>
        </div>
      </div>

      <div style={card}>
        <div style={heading}>Lenders who can see your data</div>
        {active.length === 0 && <div style={body}>No lender can see your data right now.</div>}
        {active.map(a => (
          <div key={a.access_id} style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "10px 0", borderBottom: `1px solid ${C.border}` }}>
            <div>
              <div style={{ ...body, color: C.text, fontWeight: 600 }}>{a.lender_name}</div>
              <div style={{ ...body, fontSize: 11.5 }}>Since {fmt(a.granted_at)}</div>
            </div>
            <button disabled={busyId === a.access_id} onClick={() => stop(a.access_id)} style={btn(false)}>Stop sharing</button>
          </div>
        ))}
        {past.length > 0 && (
          <div style={{ ...body, fontSize: 12, marginTop: 10 }}>
            Earlier: {past.map(a => `${a.lender_name} (${a.status})`).join(", ")}
          </div>
        )}
      </div>

      <div style={card}>
        <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 6 }}>
          <Eye size={20} color={C.good} />
          <span style={heading}>Who looked at your data</span>
        </div>
        {log.length === 0 && <div style={body}>Nothing yet.</div>}
        {log.map((row, i) => (
          <div key={i} style={{ padding: "8px 0", borderBottom: `1px solid ${C.border}` }}>
            <div style={{ ...body, color: C.text }}>{describe(row)}</div>
            <div style={{ ...body, fontSize: 11.5 }}>{fmt(row.occurred_at)}</div>
          </div>
        ))}
      </div>
    </div>
  );
}
