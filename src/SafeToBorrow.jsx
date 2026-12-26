import React, { useEffect, useState } from "react";
import { ShieldCheck } from "lucide-react";
import { supabase } from "./supabaseClient";
import { computeSafeBorrow } from "./forecast";

const C = { bg: "#0e271f", panel: "#12352a", border: "#22503f", text: "#F2F7F4", muted: "#8FA79C", good: "#34D399", warn: "#E3B341" };
const naira = (n) => `₦${Math.round(Number(n) || 0).toLocaleString()}`;
const f = { fontFamily: "'IBM Plex Sans', sans-serif" };
const h = { fontFamily: "'Space Grotesk', sans-serif" };

export default function SafeToBorrow({ profileId, refreshKey }) {
  const [result, setResult] = useState(null);

  useEffect(() => {
    let live = true;
    async function load() {
      const since = new Date(Date.now() - 130 * 86400000).toISOString().slice(0, 10);
      const { data, error } = await supabase
        .from("records")
        .select("direction,record_type,amount,amount_paid,payment_method,due_date,record_date,verification_status")
        .eq("profile_id", profileId)
        .gte("record_date", since)
        .limit(2000);
      if (!live || error || !data) return;
      setResult(computeSafeBorrow(data));
    }
    load();
    return () => { live = false; };
  }, [profileId, refreshKey]);

  if (!result) return null;

  return (
    <div style={{ background: C.panel, border: `1px solid ${C.border}`, borderRadius: 14, padding: "16px 18px" }}>
      <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 6 }}>
        <ShieldCheck size={20} color={C.good} />
        <span style={{ ...h, fontSize: 15, fontWeight: 700, color: C.text }}>How much you can safely repay</span>
      </div>

      {!result.ready ? (
        <>
          <div style={{ ...f, fontSize: 13, color: C.muted, marginBottom: 8 }}>
            Not enough history yet. You need {result.needs.length ? result.needs.join(" and ") : "more records"}.
          </div>
          {result.pendingCount > 0 && (
            <div style={{ ...f, fontSize: 12.5, color: C.warn }}>
              {result.pendingCount} sale{result.pendingCount === 1 ? "" : "s"} still waiting for the buyer to confirm. Only confirmed sales count.
            </div>
          )}
        </>
      ) : (
        <>
          <div style={{ ...f, fontSize: 12.5, color: C.muted, marginBottom: 10 }}>
            Worked out from your own confirmed sales and spending over the last {result.weeksUsed} weeks.
          </div>
          <div style={{ display: "flex", gap: 8, marginBottom: 12 }}>
            {result.terms.map(t => (
              <div key={t.days} style={{ flex: 1, background: C.bg, border: `1px solid ${C.border}`, borderRadius: 10, padding: "10px 6px", textAlign: "center" }}>
                <div style={{ ...h, fontSize: 16, fontWeight: 700, color: t.amount > 0 ? C.good : C.muted }}>{t.amount > 0 ? naira(t.amount) : "None yet"}</div>
                <div style={{ ...f, fontSize: 11.5, color: C.muted, marginTop: 2 }}>over {t.days} days</div>
              </div>
            ))}
          </div>
          <div style={{ ...f, fontSize: 13, color: C.text, marginBottom: 6 }}>
            Money left after spending in a normal week: about {naira(result.median)}. In a weak week about {naira(result.p25)}, in a good week about {naira(result.p75)}.
          </div>
          <div style={{ ...f, fontSize: 12.5, color: C.muted, lineHeight: 1.5 }}>
            Why this amount: we use half of what you keep in a weak week, and leave room for about 5 percent a month in interest and fees.
            {result.trend === "up" && " Your last 4 weeks were better than the 4 before."}
            {result.trend === "down" && " Your last 4 weeks were weaker than the 4 before, so be careful."}
          </div>
          {result.pendingCount > 0 && (
            <div style={{ ...f, fontSize: 12.5, color: C.warn, marginTop: 8 }}>
              {result.pendingCount} sale{result.pendingCount === 1 ? "" : "s"} ({naira(result.pendingValue)}) not counted because the buyer has not confirmed. Ask them to confirm to raise this.
            </div>
          )}
          {result.overdue > 0 && (
            <div style={{ ...f, fontSize: 12.5, color: C.warn, marginTop: 8 }}>
              Buyers owe you {naira(result.overdue)} past the due date. Collect it before taking a loan.
            </div>
          )}
        </>
      )}
      <div style={{ ...f, fontSize: 11.5, color: C.muted, marginTop: 10 }}>
        This is guidance from your own records. It is not a loan offer and does not decide whether a lender will lend.
      </div>
    </div>
  );
}
