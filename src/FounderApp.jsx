import React, { useEffect, useState } from "react";
import { supabase } from "./supabaseClient";

const C = {
  bg: "#0e271f",
  panel: "#12352a",
  border: "#22503f",
  text: "#F2F7F4",
  muted: "#8FA79C",
  good: "#34D399",
  warn: "#E3B341",
};

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
function weekLabel(iso) {
  const [y, m, d] = String(iso).split("-").map(Number);
  if (!y) return String(iso);
  return `${d} ${MONTHS[m - 1]}`;
}
const naira = (n) => `₦${Number(n || 0).toLocaleString()}`;

function Stat({ label, value, sub }) {
  return (
    <div style={{ flex: "1 1 140px", background: C.panel, border: `1px solid ${C.border}`, borderRadius: 12, padding: "14px 14px" }}>
      <div style={{ fontFamily: "'Space Grotesk', sans-serif", fontSize: 24, fontWeight: 700, color: C.text }}>{value}</div>
      <div style={{ fontFamily: "'IBM Plex Sans', sans-serif", fontSize: 12.5, color: C.muted, marginTop: 2 }}>{label}</div>
      {sub && <div style={{ fontFamily: "'IBM Plex Sans', sans-serif", fontSize: 11.5, color: C.muted, marginTop: 4 }}>{sub}</div>}
    </div>
  );
}

function Goal({ label, value, target }) {
  const pct = Math.max(0, Math.min(value / target, 1));
  return (
    <div style={{ marginBottom: 12 }}>
      <div style={{ display: "flex", justifyContent: "space-between", fontFamily: "'IBM Plex Sans', sans-serif", fontSize: 13, color: C.text, marginBottom: 5 }}>
        <span>{label}</span>
        <span style={{ color: C.muted }}>{value} of {target}</span>
      </div>
      <div style={{ height: 10, background: C.border, borderRadius: 6, overflow: "hidden" }}>
        <div style={{ height: "100%", width: `${pct * 100}%`, background: C.good, borderRadius: 6 }} />
      </div>
    </div>
  );
}

export default function FounderApp() {
  const [state, setState] = useState("loading"); // loading | signedout | denied | error | ready
  const [data, setData] = useState(null);
  const [weeks, setWeeks] = useState(8);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    let live = true;
    async function run() {
      setState("loading");
      const { data: s } = await supabase.auth.getSession();
      if (!s || !s.session) { if (live) setState("signedout"); return; }
      const { data: res, error } = await supabase.rpc("founder_metrics_me", { p_weeks: weeks });
      if (!live) return;
      if (error) {
        setState(/not allowed/i.test(error.message || "") ? "denied" : "error");
        return;
      }
      setData(res);
      setState("ready");
    }
    run();
    return () => { live = false; };
  }, [weeks]);

  const wrap = (children) => (
    <div style={{ background: C.bg, minHeight: "100vh", paddingBottom: 40 }}>
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=Space+Grotesk:wght@700&family=IBM+Plex+Sans:wght@400;600&display=swap');
        * { box-sizing: border-box; }
      `}</style>
      <div style={{ maxWidth: 560, margin: "0 auto", padding: "24px 18px" }}>{children}</div>
    </div>
  );

  const msg = (title, body) => wrap(
    <div style={{ textAlign: "center", paddingTop: 60 }}>
      <div style={{ fontFamily: "'Space Grotesk', sans-serif", fontSize: 20, fontWeight: 700, color: C.text, marginBottom: 10 }}>{title}</div>
      <div style={{ fontFamily: "'IBM Plex Sans', sans-serif", fontSize: 14, color: C.muted, lineHeight: 1.5, marginBottom: 20 }}>{body}</div>
      <a href="/" style={{ color: C.good, fontFamily: "'IBM Plex Sans', sans-serif", fontWeight: 600 }}>Go to the app</a>
    </div>
  );

  if (state === "loading") return wrap(<div style={{ color: C.muted, fontFamily: "'IBM Plex Sans', sans-serif", textAlign: "center", paddingTop: 60 }}>Loading...</div>);
  if (state === "signedout") return msg("Sign in first", "Sign in on the main app with your phone and PIN, then open this page again.");
  if (state === "denied") return msg("Founder page", "This page is only for the Yieldline founder account.");
  if (state === "error") return msg("Could not load", "Check your network and try again.");

  const tot = (data && data.totals) || {};
  const rows = (data && data.weekly) || [];
  const maxSales = Math.max(1, ...rows.map(r => Number(r.sales_recorded) || 0));

  const summary = [
    `Yieldline numbers`,
    `Traders: ${tot.traders || 0}`,
    `Sales recorded: ${tot.sales_recorded || 0}`,
    `Sales confirmed: ${tot.sales_confirmed || 0} (${naira(tot.confirmed_value)})`,
    `Traders with 3 or more confirmed sales: ${tot.traders_with_3_confirmed || 0} of 30`,
    `Active lenders: ${tot.active_lenders || 0}, lender views: ${tot.active_lender_accesses || 0}`,
    `Traders who agreed to share anonymous data: ${tot.aggregate_consent_traders || 0}`,
  ].join("\n");

  async function copy() {
    try { await navigator.clipboard.writeText(summary); setCopied(true); setTimeout(() => setCopied(false), 2000); } catch (e) {}
  }

  return wrap(
    <>
      <div style={{ fontFamily: "'Space Grotesk', sans-serif", fontSize: 22, fontWeight: 700, color: C.text }}>Founder numbers</div>
      <div style={{ fontFamily: "'IBM Plex Sans', sans-serif", fontSize: 12.5, color: C.muted, marginBottom: 16 }}>
        Only you can see this page. Test accounts are counted too.
      </div>

      <div style={{ background: C.panel, border: `1px solid ${C.border}`, borderRadius: 12, padding: "14px 14px", marginBottom: 14 }}>
        <div style={{ fontFamily: "'Space Grotesk', sans-serif", fontSize: 14, fontWeight: 700, color: C.text, marginBottom: 10 }}>Proof to build</div>
        <Goal label="Traders with 3 confirmed sales" value={Number(tot.traders_with_3_confirmed || 0)} target={30} />
        <Goal label="Lenders using Yieldline" value={Number(tot.active_lenders || 0)} target={1} />
      </div>

      <div style={{ display: "flex", flexWrap: "wrap", gap: 10, marginBottom: 14 }}>
        <Stat label="Traders" value={tot.traders || 0} />
        <Stat label="Sales recorded" value={tot.sales_recorded || 0} />
        <Stat label="Sales confirmed" value={tot.sales_confirmed || 0} sub={`${naira(tot.confirmed_value)} confirmed`} />
        <Stat label="Lender views of traders" value={tot.active_lender_accesses || 0} />
        <Stat label="Agreed to share anonymous data" value={tot.aggregate_consent_traders || 0} />
      </div>

      <div style={{ background: C.panel, border: `1px solid ${C.border}`, borderRadius: 12, padding: "14px 14px", marginBottom: 14 }}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 10 }}>
          <div style={{ fontFamily: "'Space Grotesk', sans-serif", fontSize: 14, fontWeight: 700, color: C.text }}>Week by week</div>
          <div style={{ display: "flex", gap: 6 }}>
            {[8, 26].map(w => (
              <button key={w} onClick={() => setWeeks(w)} style={{
                padding: "4px 10px", borderRadius: 8, fontSize: 12,
                border: `1px solid ${weeks === w ? C.good : C.border}`,
                background: weeks === w ? C.good : "transparent",
                color: weeks === w ? "#0e271f" : C.muted, fontFamily: "'IBM Plex Sans', sans-serif", fontWeight: 600, cursor: "pointer"
              }}>{w} weeks</button>
            ))}
          </div>
        </div>
        <div style={{ overflowX: "auto" }}>
          <table style={{ width: "100%", borderCollapse: "collapse", fontFamily: "'IBM Plex Sans', sans-serif", fontSize: 12.5, color: C.text }}>
            <thead>
              <tr style={{ color: C.muted, textAlign: "left" }}>
                <th style={{ padding: "6px 6px 6px 0" }}>Week of</th>
                <th style={{ padding: 6 }}>New</th>
                <th style={{ padding: 6 }}>Active</th>
                <th style={{ padding: 6 }}>Sales</th>
                <th style={{ padding: 6 }}>Confirmed</th>
                <th style={{ padding: 6 }}>Value</th>
              </tr>
            </thead>
            <tbody>
              {rows.map(r => (
                <tr key={r.wk} style={{ borderTop: `1px solid ${C.border}` }}>
                  <td style={{ padding: "7px 6px 7px 0" }}>{weekLabel(r.wk)}</td>
                  <td style={{ padding: 6 }}>{r.new_traders}</td>
                  <td style={{ padding: 6 }}>{r.active_traders}</td>
                  <td style={{ padding: 6 }}>
                    <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                      <span>{r.sales_recorded}</span>
                      <div style={{ height: 6, width: `${(Number(r.sales_recorded) / maxSales) * 40}px`, background: C.good, borderRadius: 3 }} />
                    </div>
                  </td>
                  <td style={{ padding: 6 }}>{r.sales_confirmed}</td>
                  <td style={{ padding: 6 }}>{naira(r.confirmed_value)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <button onClick={copy} style={{
        width: "100%", padding: "12px", borderRadius: 10, border: "none", background: C.good, color: "#0e271f",
        fontFamily: "'Space Grotesk', sans-serif", fontSize: 14, fontWeight: 700, cursor: "pointer"
      }}>
        {copied ? "Copied" : "Copy summary to share"}
      </button>
    </>
  );
}
