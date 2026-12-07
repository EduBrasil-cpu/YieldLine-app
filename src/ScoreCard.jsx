import React, { useState } from "react";
import { Star, ChevronDown, ChevronUp, Hourglass } from "lucide-react";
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

const SCORE_MIN = 300;
const SCORE_MAX = 850;

const TIPS = {
  volume: "Record more sales and ask your buyers to confirm them.",
  consistency: "Repay any loan recorded by a lender on time. This is the biggest way to raise your score.",
  references: "Ask your trade references to confirm using the link we send them.",
  longevity: "This grows the longer you use Yieldline. CAC registration adds points.",
};

function confidenceColor(level) {
  if (level === "high") return C.good;
  if (level === "medium") return C.warn;
  return C.muted;
}

function ScoreRing({ score }) {
  const pct = Math.max(0, Math.min((score - SCORE_MIN) / (SCORE_MAX - SCORE_MIN), 1));
  const circumference = 2 * Math.PI * 58;
  const offset = circumference * (1 - pct);
  const word = score >= 720 ? "VERY GOOD" : score >= 550 ? "GOOD" : "GETTING BETTER";
  return (
    <div style={{ position: "relative", width: 160, height: 160, margin: "0 auto" }}>
      <svg width="160" height="160" viewBox="0 0 140 140">
        <circle cx="70" cy="70" r="58" fill="none" stroke={C.border} strokeWidth="14" />
        <circle
          cx="70" cy="70" r="58" fill="none" stroke={C.good} strokeWidth="14" strokeLinecap="round"
          strokeDasharray={circumference} strokeDashoffset={offset} transform="rotate(-90 70 70)"
        />
      </svg>
      <div style={{ position: "absolute", inset: 0, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center" }}>
        <div style={{ fontFamily: "'Space Grotesk', sans-serif", fontSize: 34, fontWeight: 700, color: C.text, lineHeight: 1 }}>{score}</div>
        <Star size={16} color={C.good} fill={C.good} style={{ marginTop: 6 }} />
        <div style={{ fontFamily: "'Space Grotesk', sans-serif", fontSize: 11.5, fontWeight: 700, color: C.muted, marginTop: 4, textAlign: "center" }}>
          {word}
        </div>
      </div>
    </div>
  );
}

export default function ScoreCard({ profile, language = "en" }) {
  const [open, setOpen] = useState(false);
  const status = profile?.score_status || "insufficient_data";
  const breakdown = profile?.score_breakdown;
  const counts = breakdown?.counts || {};
  const trusted = (counts.verified || 0) + (counts.confirmed || 0);
  const needed = breakdown?.min_trusted_sales_required || 3;
  const level = profile?.score_confidence || "none";

  if (status !== "scored") {
    return (
      <div style={{ background: C.panel, border: `1px solid ${C.border}`, borderRadius: 16, padding: "22px 20px", textAlign: "center" }}>
        <Hourglass size={34} color={C.warn} />
        <div style={{ fontFamily: "'Space Grotesk', sans-serif", fontSize: 18, fontWeight: 700, color: C.text, marginTop: 10 }}>
          {t("not_enough_data", language)}
        </div>
        <div style={{ display: "flex", gap: 8, justifyContent: "center", margin: "14px 0" }}>
          {Array.from({ length: needed }).map((_, i) => (
            <div key={i} style={{
              width: 14, height: 14, borderRadius: "50%",
              background: i < trusted ? C.good : "transparent",
              border: `2px solid ${i < trusted ? C.good : C.border}`,
            }} />
          ))}
        </div>
        <div style={{ fontFamily: "'IBM Plex Sans', sans-serif", fontSize: 13, color: C.muted, lineHeight: 1.5 }}>
          {Math.min(trusted, needed)} / {needed}. {t("not_enough_data_sub", language)}
        </div>
        {(counts.pending || 0) > 0 && (
          <div style={{ fontFamily: "'IBM Plex Sans', sans-serif", fontSize: 12.5, color: C.warn, marginTop: 10 }}>
            {counts.pending} waiting for confirmation
          </div>
        )}
      </div>
    );
  }

  const components = breakdown?.components || [];
  const gaps = components.filter(c => c.points < c.max);

  return (
    <div>
      <ScoreRing score={profile.score_total} />
      <div style={{ display: "flex", justifyContent: "center", alignItems: "center", gap: 8, marginTop: 12 }}>
        <span style={{ fontFamily: "'IBM Plex Sans', sans-serif", fontSize: 12.5, color: C.muted }}>{t("confidence", language)}:</span>
        <span style={{
          fontFamily: "'Space Grotesk', sans-serif", fontSize: 12.5, fontWeight: 700, color: "#0e271f",
          background: confidenceColor(level), padding: "3px 12px", borderRadius: 12,
        }}>
          {t(`conf_${level}`, language)}
        </span>
      </div>

      <div style={{ textAlign: "center", marginTop: 12 }}>
        <button onClick={() => setOpen(o => !o)} style={{
          background: "none", border: `1px solid ${C.border}`, color: C.text, borderRadius: 20,
          padding: "7px 16px", cursor: "pointer", fontFamily: "'IBM Plex Sans', sans-serif", fontSize: 13, fontWeight: 600,
          display: "inline-flex", alignItems: "center", gap: 6,
        }}>
          {open ? t("hide_details", language) : t("why_this_score", language)}
          {open ? <ChevronUp size={15} /> : <ChevronDown size={15} />}
        </button>
      </div>

      {open && (
        <div style={{ background: C.panel, border: `1px solid ${C.border}`, borderRadius: 14, padding: "16px 18px", marginTop: 14 }}>
          {components.map(c => (
            <div key={c.key} style={{ marginBottom: 14 }}>
              <div style={{ display: "flex", justifyContent: "space-between", fontFamily: "'IBM Plex Sans', sans-serif", fontSize: 13.5, color: C.text, fontWeight: 600 }}>
                <span>{c.label}</span>
                <span>{c.points} / {c.max}</span>
              </div>
              <div style={{ height: 8, background: C.border, borderRadius: 5, margin: "6px 0", overflow: "hidden" }}>
                <div style={{ height: "100%", width: `${Math.min(100, (c.points / c.max) * 100)}%`, background: C.good }} />
              </div>
              <div style={{ fontFamily: "'IBM Plex Sans', sans-serif", fontSize: 12, color: C.muted, lineHeight: 1.45 }}>{c.detail}</div>
            </div>
          ))}

          {gaps.length > 0 && (
            <div style={{ borderTop: `1px solid ${C.border}`, paddingTop: 12 }}>
              <div style={{ fontFamily: "'Space Grotesk', sans-serif", fontSize: 14, fontWeight: 700, color: C.text, marginBottom: 6 }}>
                {t("how_to_improve", language)}
              </div>
              {gaps.map(c => (
                <div key={c.key} style={{ fontFamily: "'IBM Plex Sans', sans-serif", fontSize: 12.5, color: C.muted, marginBottom: 4 }}>
                  {c.label}: {TIPS[c.key]}
                </div>
              ))}
            </div>
          )}

          {(counts.pending || 0) > 0 && (
            <div style={{ fontFamily: "'IBM Plex Sans', sans-serif", fontSize: 12.5, color: C.warn, marginTop: 10 }}>
              {counts.pending} recorded sales are waiting for confirmation and do not count yet.
            </div>
          )}
          {profile.score_model_version && (
            <div style={{ fontFamily: "'IBM Plex Sans', sans-serif", fontSize: 11, color: C.muted, marginTop: 12 }}>
              Scoring model version {profile.score_model_version}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
