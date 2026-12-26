import React, { useEffect, useState } from "react";
import { BadgeCheck, ShieldCheck } from "lucide-react";
import { supabase } from "./supabaseClient";

const C = { bg: "#0e271f", panel: "#12352a", border: "#22503f", text: "#F2F7F4", muted: "#8FA79C", good: "#34D399", warn: "#E3B341" };
const f = { fontFamily: "'IBM Plex Sans', sans-serif" };
const h = { fontFamily: "'Space Grotesk', sans-serif" };
const naira = (n) => `₦${Math.round(Number(n) || 0).toLocaleString()}`;
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const monthLabel = (ym) => { const [y, m] = String(ym).split("-"); return `${MONTHS[Number(m) - 1]} ${String(y).slice(2)}`; };
const dateLabel = (d) => { if (!d) return "none yet"; const [y, m, dd] = String(d).slice(0, 10).split("-"); return `${Number(dd)} ${MONTHS[Number(m) - 1]} ${y}`; };
const TIER = { not_scored: "Not scored yet", building: "Building", fair: "Fair", good: "Good", very_good: "Very good", excellent: "Excellent" };

function Stat({ label, value }) {
  return (
    <div style={{ flex: "1 1 130px", background: C.panel, border: `1px solid ${C.border}`, borderRadius: 12, padding: "12px 12px" }}>
      <div style={{ ...h, fontSize: 20, fontWeight: 700, color: C.text }}>{value}</div>
      <div style={{ ...f, fontSize: 12, color: C.muted, marginTop: 2 }}>{label}</div>
    </div>
  );
}

export default function PassportPage({ token }) {
  const [state, setState] = useState("loading");
  const [d, setD] = useState(null);

  useEffect(() => {
    // Keep passports out of search engines.
    const meta = document.createElement("meta");
    meta.name = "robots"; meta.content = "noindex, nofollow";
    document.head.appendChild(meta);
    document.title = "Yieldline Trade Passport";
    let live = true;
    supabase.rpc("get_passport", { p_token: token }).then(({ data, error }) => {
      if (!live) return;
      if (error) { setState("error"); return; }
      if (!data) { setState("invalid"); return; }
      setD(data); setState("ready");
    });
    return () => { live = false; document.head.removeChild(meta); };
  }, [token]);

  const wrap = (children) => (
    <div style={{ background: C.bg, minHeight: "100vh", paddingBottom: 40 }}>
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=Space+Grotesk:wght@700&family=IBM+Plex+Sans:wght@400;600&display=swap');
        * { box-sizing: border-box; }
        @media print { .noprint { display: none !important; } body { background: #fff; } }
      `}</style>
      <div style={{ maxWidth: 520, margin: "0 auto", padding: "24px 18px" }}>{children}</div>
    </div>
  );

  if (state === "loading") return wrap(<div style={{ ...f, color: C.muted, textAlign: "center", paddingTop: 60 }}>Loading...</div>);
  if (state === "error") return wrap(<div style={{ ...f, color: C.muted, textAlign: "center", paddingTop: 60 }}>Could not load this passport. Check your network and try again.</div>);
  if (state === "invalid") return wrap(
    <div style={{ textAlign: "center", paddingTop: 60 }}>
      <div style={{ ...h, fontSize: 20, fontWeight: 700, color: C.text, marginBottom: 8 }}>This passport is not available</div>
      <div style={{ ...f, fontSize: 14, color: C.muted }}>The link may have been turned off or may have expired. Ask the trader for a new one.</div>
    </div>
  );

  const s = d.stats || {};
  const sc = d.score || {};
  const months = d.months || [];
  const maxV = Math.max(1, ...months.map(m => Number(m.value) || 0));
  const id = d.identity || {};
  const verticals = (d.verticals || []).map(v => v === "livestock" ? "Livestock" : v === "services" ? "Services" : "Grain").join(", ");

  return wrap(
    <>
      <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 14 }}>
        <ShieldCheck size={22} color={C.good} />
        <span style={{ ...h, fontSize: 14, fontWeight: 700, color: C.good, letterSpacing: 0.5 }}>YIELDLINE TRADE PASSPORT</span>
      </div>

      <div style={{ ...h, fontSize: 26, fontWeight: 700, color: C.text }}>{d.name}</div>
      <div style={{ ...f, fontSize: 13, color: C.muted, marginBottom: 16 }}>
        {verticals || "Trader"}{d.state ? `, ${d.state}` : ""}. On Yieldline since {dateLabel(d.member_since)}.
      </div>

      <div style={{ background: C.panel, border: `1px solid ${C.border}`, borderRadius: 14, padding: "14px 16px", marginBottom: 14 }}>
        <div style={{ ...f, fontSize: 12.5, color: C.muted }}>Yieldline score</div>
        {sc.value ? (
          <div style={{ ...h, fontSize: 34, fontWeight: 700, color: C.good }}>{sc.value} <span style={{ ...f, fontSize: 14, color: C.muted, fontWeight: 400 }}>out of 850, {TIER[sc.tier] || sc.tier}</span></div>
        ) : (
          <div style={{ ...f, fontSize: 14, color: C.text, marginTop: 4 }}>Not scored yet. A score needs at least 3 sales confirmed by buyers.</div>
        )}
      </div>

      <div style={{ display: "flex", flexWrap: "wrap", gap: 10, marginBottom: 14 }}>
        <Stat label="Sales confirmed by buyers" value={s.confirmed_sales || 0} />
        <Stat label="Value of confirmed sales" value={naira(s.confirmed_value)} />
        <Stat label="Different buyers" value={s.confirmed_buyers || 0} />
        <Stat label="Buyers who came back" value={s.repeat_buyer_rate == null ? "Not yet" : `${s.repeat_buyer_rate}%`} />
        <Stat label="Active weeks, last 6 months" value={s.active_weeks_26 || 0} />
        <Stat label="Trades matched by both sides" value={s.corroborated_trades || 0} />
        <Stat label="Disputed records" value={s.disputed || 0} />
      </div>

      <div style={{ background: C.panel, border: `1px solid ${C.border}`, borderRadius: 14, padding: "14px 16px", marginBottom: 14 }}>
        <div style={{ ...h, fontSize: 14, fontWeight: 700, color: C.text, marginBottom: 10 }}>Confirmed sales by month</div>
        {months.map(m => (
          <div key={m.month} style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 6 }}>
            <div style={{ ...f, fontSize: 12, color: C.muted, width: 54 }}>{monthLabel(m.month)}</div>
            <div style={{ flex: 1, background: C.bg, borderRadius: 4, height: 10, overflow: "hidden" }}>
              <div style={{ height: "100%", width: `${(Number(m.value) / maxV) * 100}%`, background: C.good }} />
            </div>
            <div style={{ ...f, fontSize: 12, color: C.text, width: 92, textAlign: "right" }}>{naira(m.value)}</div>
          </div>
        ))}
      </div>

      <div style={{ background: C.panel, border: `1px solid ${C.border}`, borderRadius: 14, padding: "14px 16px", marginBottom: 14 }}>
        <div style={{ ...h, fontSize: 14, fontWeight: 700, color: C.text, marginBottom: 8 }}>Checks</div>
        {[["ID verified", id.id_verified], ["BVN verified", id.bvn_verified], ["Business registered with CAC", id.cac_registered]].map(([lab, ok]) => (
          <div key={lab} style={{ display: "flex", alignItems: "center", gap: 8, ...f, fontSize: 13, color: ok ? C.text : C.muted, marginBottom: 4 }}>
            <BadgeCheck size={16} color={ok ? C.good : C.border} /> {lab}{ok ? "" : ": not yet"}
          </div>
        ))}
        <div style={{ ...f, fontSize: 12.5, color: C.muted, marginTop: 8 }}>
          First sale recorded {dateLabel(s.first_trade)}. Latest confirmed sale {dateLabel(s.last_trade)}.
        </div>
      </div>

      <div style={{ ...f, fontSize: 11.5, color: C.muted, lineHeight: 1.5 }}>
        Every figure counts only sales that the buyer confirmed on Yieldline. Buyer names and phone numbers are never shown here. Yieldline does not lend and does not guarantee repayment. This page was made on {dateLabel(d.generated_at)} and works until {dateLabel(d.expires_at)}.
      </div>
      <button className="noprint" onClick={() => window.print()} style={{
        marginTop: 14, width: "100%", padding: "12px", borderRadius: 10, border: `1px solid ${C.border}`, background: "transparent",
        color: C.text, ...f, fontSize: 13, fontWeight: 600, cursor: "pointer" }}>
        Print or save as PDF
      </button>
    </>
  );
}
