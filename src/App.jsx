import React, { useState, useEffect } from "react";
import {
  Wheat, Bird, Briefcase, Coins, ArrowUpCircle, ArrowDownCircle,
  CheckCircle2, Circle, ShieldCheck, Calendar, Star, Camera, Users, BadgeCheck, Wallet, LogOut
} from "lucide-react";
import { supabase } from "./supabaseClient";
import Auth from "./Auth";
import Onboarding from "./Onboarding";
import WalletScreen from "./Wallet";
import DocumentUpload from "./DocumentUpload";
import ManualTradeEntry from "./ManualTradeEntry";
import { t } from "./translations";
import TradePayments from "./TradePayments";
import ScoreCard from "./ScoreCard";
import TradeRecordRow from "./TradeRecordRow";
import MyBuyers from "./MyBuyers";
import BusinessReport from "./BusinessReport";
import ConsentCenter from "./ConsentCenter";
import ConfirmTrade from "./ConfirmTrade";
import LenderApp from "./LenderApp";
import FounderApp from "./FounderApp";
import PendingSync from "./PendingSync";
import MarketPrices from "./MarketPrices";
import PassportPage from "./PassportPage";
import PassportCard from "./PassportCard";
import SafeToBorrow from "./SafeToBorrow";
import Receivables from "./Receivables";
import BankStatement from "./BankStatement";
import LoanRequestCard from "./LoanRequestCard";
import TradeNetworkCard from "./TradeNetworkCard";
import { cashIn } from "./forecast";
import { readCache, saveCache } from "./offlineQueue";
import LoansCard from "./LoansCard";
import Batches from "./Batches";

/* ---------------- Colors ---------------- */
const C = {
  bg: "#0e271f",
  panel: "#12352a",
  border: "#22503f",
  text: "#F2F7F4",
  muted: "#8FA79C",
  good: "#34D399",
  warn: "#E3B341",
};

// Score scale is now 300 to 850, matching the Yieldline scoring model.
// This used to be out of 900 — changed here to stay in sync with the
// database scoring function (calculate_vertical_score).
const SCORE_MAX = 850;
const SCORE_MIN = 300;

function ScoreCircle({ score }) {
  const pct = Math.max(0, Math.min((score - SCORE_MIN) / (SCORE_MAX - SCORE_MIN), 1));
  const circumference = 2 * Math.PI * 58;
  const offset = circumference * (1 - pct);
  const word = score >= 720 ? "VERY GOOD" : score >= 550 ? "GOOD" : "GETTING BETTER";
  return (
    <div style={{ position: "relative", width: 160, height: 160, margin: "0 auto" }}>
      <svg width="160" height="160" viewBox="0 0 140 140">
        <circle cx="70" cy="70" r="58" fill="none" stroke={C.border} strokeWidth="14" />
        <circle
          cx="70" cy="70" r="58" fill="none"
          stroke={C.good} strokeWidth="14" strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={offset}
          transform="rotate(-90 70 70)"
        />
      </svg>
      <div style={{ position: "absolute", inset: 0, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center" }}>
        <Star size={28} color={C.good} fill={C.good} />
        <div style={{ fontFamily: "'Space Grotesk', sans-serif", fontSize: 15, fontWeight: 700, color: C.text, marginTop: 6, textAlign: "center", lineHeight: 1.2 }}>
          {word}
        </div>
      </div>
    </div>
  );
}

function BigToggle({ type, setType }) {
  const opts = [
    { id: "grain", label: "Grain", icon: <Wheat size={30} /> },
    { id: "livestock", label: "Birds", icon: <Bird size={30} /> },
    { id: "services", label: "Services", icon: <Briefcase size={30} /> },
  ];
  return (
    <div style={{ display: "flex", gap: 10, justifyContent: "center", flexWrap: "wrap" }}>
      {opts.map(o => (
        <button key={o.id} onClick={() => setType(o.id)}
          style={{
            display: "flex", flexDirection: "column", alignItems: "center", gap: 6,
            padding: "16px 22px", borderRadius: 14, cursor: "pointer",
            background: type === o.id ? C.good : C.panel,
            color: type === o.id ? "#0e271f" : C.text,
            border: `2px solid ${type === o.id ? C.good : C.border}`,
          }}>
          {o.icon}
          <span style={{ fontFamily: "'Space Grotesk', sans-serif", fontSize: 15, fontWeight: 700 }}>{o.label}</span>
        </button>
      ))}
    </div>
  );
}

function MoneyCard({ inFlow, label, amount, icon }) {
  return (
    <div style={{
      flex: "1 1 140px", background: C.panel, border: `2px solid ${inFlow ? C.good : C.warn}`,
      borderRadius: 14, padding: 18, display: "flex", flexDirection: "column", alignItems: "center", gap: 8
    }}>
      {icon}
      <div style={{ fontFamily: "'Space Grotesk', sans-serif", fontSize: 22, fontWeight: 700, color: C.text }}>{amount}</div>
      <div style={{ fontFamily: "'IBM Plex Sans', sans-serif", fontSize: 13, color: C.muted, textAlign: "center" }}>{label}</div>
    </div>
  );
}

function RecordRow({ r }) {
  const isIn = r.direction === "in";
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 12, padding: "12px 0", borderBottom: `1px solid ${C.border}` }}>
      {isIn
        ? <ArrowUpCircle size={26} color={C.good} />
        : <ArrowDownCircle size={26} color={C.warn} />}
      <div style={{ flex: 1 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
          <span style={{ fontFamily: "'IBM Plex Sans', sans-serif", fontSize: 15, fontWeight: 600, color: C.text }}>{r.label}</span>
          {r.trusted && <BadgeCheck size={15} color={C.good} />}
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 4, marginTop: 2 }}>
          <Calendar size={13} color={C.muted} />
          <span style={{ fontFamily: "'IBM Plex Sans', sans-serif", fontSize: 12, color: C.muted }}>{r.record_date}</span>
        </div>
      </div>
      <div style={{ fontFamily: "'Space Grotesk', sans-serif", fontSize: 16, fontWeight: 700, color: isIn ? C.good : C.warn }}>
        ₦{Number(r.amount).toLocaleString()}
      </div>
    </div>
  );
}

function BorrowCard({ score, language }) {
  const pct = Math.max(0, Math.min((score - SCORE_MIN) / (SCORE_MAX - SCORE_MIN), 1));
  const limit = Math.round(pct * 3000000);
  return (
    <div style={{ background: C.panel, border: `1px solid ${C.border}`, borderRadius: 14, padding: "16px 18px" }}>
      <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 10 }}>
        <Wallet size={20} color={C.good} />
        <span style={{ fontFamily: "'Space Grotesk', sans-serif", fontSize: 15, fontWeight: 700, color: C.text }}>
          How much you can borrow
        </span>
      </div>
      <div style={{ fontFamily: "'Space Grotesk', sans-serif", fontSize: 26, fontWeight: 700, color: C.good, marginBottom: 8 }}>
        ₦{limit.toLocaleString()}
      </div>
      <div style={{ height: 10, background: C.border, borderRadius: 6, overflow: "hidden", marginBottom: 8 }}>
        <div style={{ height: "100%", width: `${pct * 100}%`, background: C.good, borderRadius: 6 }} />
      </div>
      <div style={{ fontFamily: "'IBM Plex Sans', sans-serif", fontSize: 12.5, color: C.muted }}>
        Keep recording your sales to borrow more.
      </div>
      <div style={{ fontFamily: "'IBM Plex Sans', sans-serif", fontSize: 11.5, color: C.muted, marginTop: 6 }}>
        {t("borrow_note", language)}
      </div>
    </div>
  );
}

function GroupCard({ members }) {
  return (
    <div style={{ background: C.panel, border: `1px solid ${C.border}`, borderRadius: 14, padding: "16px 18px" }}>
      <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 10 }}>
        <Users size={20} color={C.good} />
        <span style={{ fontFamily: "'Space Grotesk', sans-serif", fontSize: 15, fontWeight: 700, color: C.text }}>
          Your group
        </span>
      </div>
      <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
        {members.map((m, i) => (
          <div key={i} style={{
            width: 46, height: 46, borderRadius: "50%", background: C.border,
            display: "flex", alignItems: "center", justifyContent: "center",
            fontFamily: "'Space Grotesk', sans-serif", fontSize: 14, fontWeight: 700, color: C.text
          }}>
            {m.slice(0, 1)}
          </div>
        ))}
      </div>
      <div style={{ fontFamily: "'IBM Plex Sans', sans-serif", fontSize: 12.5, color: C.muted, marginTop: 10 }}>
        You all help each other pay back on time.
      </div>
    </div>
  );
}

function ChecklistRow({ item, onToggle }) {
  return (
    <button onClick={onToggle} style={{
      width: "100%", display: "flex", alignItems: "center", gap: 14, padding: "14px 4px",
      borderBottom: `1px solid ${C.border}`, background: "none", border: "none", cursor: "pointer", textAlign: "left"
    }}>
      {item.done
        ? <CheckCircle2 size={28} color={C.good} />
        : <Circle size={28} color={C.muted} />}
      <span style={{ fontFamily: "'IBM Plex Sans', sans-serif", fontSize: 15, color: C.text, flex: 1 }}>{item.label}</span>
      {!item.done && item.needs_photo && <Camera size={22} color={C.warn} />}
    </button>
  );
}

// Routing without a library: /confirm/<token> is the public page buyers open,
// /lender is the lender dashboard, everything else is the trader app.
export default function App() {
  const path = window.location.pathname;
  if (path.startsWith("/confirm/")) {
    return <ConfirmTrade token={path.split("/")[2] || ""} />;
  }
  if (path.startsWith("/lender")) {
    return <LenderApp />;
  }
  if (path.startsWith("/passport/")) {
    return <PassportPage token={path.split("/")[2] || ""} />;
  }
  if (path.startsWith("/founder")) {
    return <FounderApp />;
  }
  return <SimpleYieldline />;
}

function SimpleYieldline() {
  const [session, setSession] = useState(null);
  const [checkingSession, setCheckingSession] = useState(true);
  const [tab, setTab] = useState("dashboard"); // "dashboard" | "wallet" | "documents" | "pay"
  const [type, setType] = useState("grain");
  const [items, setItems] = useState([]);
  const [profile, setProfile] = useState(null);
  const [records, setRecords] = useState([]);
  const [group, setGroup] = useState([]);
  const [loading, setLoading] = useState(true);
  const [reloadKey, setReloadKey] = useState(0);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all"); // all | pending | confirmed | disputed
  const [showAllRecords, setShowAllRecords] = useState(false);
  const [offlineView, setOfflineView] = useState(false);
  const isGrain = type === "grain";

  useEffect(() => {
    supabase.auth.getSession().then(({ data: { session } }) => {
      let s = session;
      // With no network an old sign in cannot be refreshed. Keep the trader
      // inside the app so they can still record sales; the saved copy is used.
      if (!s && typeof navigator !== "undefined" && navigator.onLine === false) {
        try {
          const raw = localStorage.getItem("sb-bhkrnjeckpklbbrbpovh-auth-token");
          const parsed = raw ? JSON.parse(raw) : null;
          if (parsed && parsed.user) s = parsed;
        } catch (e) {}
      }
      setSession(s);
      setCheckingSession(false);
    });
    const { data: listener } = supabase.auth.onAuthStateChange((_event, session) => {
      setSession(session);
    });
    return () => listener.subscription.unsubscribe();
  }, []);

  useEffect(() => {
    if (!session) return;
    async function load() {
      setLoading(true);
      // Each signed-in farmer sees only their own profile, enforced by RLS too.
      const uid = session.user.id;
      const { data: profiles, error: profileError } = await supabase.from("profiles").select("*").eq("user_id", uid).limit(1);
      let p = profiles?.[0];
      if (!p && profileError) {
        // No network: open with the copy saved on this phone.
        const cached = readCache(uid);
        if (cached && cached.profile) {
          setOfflineView(true);
          setProfile(cached.profile);
          setRecords((cached.records && cached.records[type]) || []);
          setItems(cached.items || []);
          setGroup(cached.group || []);
          setLoading(false);
          return;
        }
      }
      setOfflineView(false);
      setProfile(p);
      if (p) {
        const { data: recs } = await supabase
          .from("records")
          .select("*")
          .eq("profile_id", p.id)
          .eq("vertical", type)
          .order("record_date", { ascending: false })
          .limit(500);
        setRecords(recs || []);

        const { data: checklistItems } = await supabase
          .from("checklist_items")
          .select("*")
          .eq("profile_id", p.id);
        setItems(checklistItems || []);

        const { data: members } = await supabase
          .from("group_members")
          .select("*")
          .eq("profile_id", p.id);
        const groupNames = members?.map(m => m.member_name) || [];
        setGroup(groupNames);

        saveCache(uid, { profile: p, items: checklistItems || [], group: groupNames, records: { [type]: recs || [] } });
      }
      setLoading(false);
    }
    load();
  }, [type, session, reloadKey]);

  const toggleItem = async (id, currentDone) => {
    setItems(items.map(it => it.id === id ? { ...it, done: !currentDone } : it));
    await supabase.from("checklist_items").update({ done: !currentDone }).eq("id", id);
  };

  // Score now comes from calculate_vertical_score() in the database,
  // recalculated automatically whenever records, checklist items, or trade
  // references change. The app just reads the current value, it never
  // computes or increments it client-side. The fresh schema stores a
  // single score_total per trader rather than separate grain/livestock
  // scores.
  const score = profile ? profile.score_total : SCORE_MIN;
  const moneyIn = records.filter(r => r.direction === "in").reduce((sum, r) => sum + cashIn(r), 0);
  const moneyOut = records.filter(r => r.direction === "out").reduce((sum, r) => sum + Number(r.amount), 0);

  const q = search.trim().toLowerCase();
  const filteredRecords = records.filter(r => {
    const st = r.verification_status || "pending";
    if (statusFilter === "pending" && st !== "pending") return false;
    if (statusFilter === "confirmed" && st !== "confirmed" && st !== "verified") return false;
    if (statusFilter === "disputed" && st !== "disputed") return false;
    if (!q) return true;
    const hay = [r.label, r.counterparty_name, r.counterparty_phone, r.record_date, String(r.amount), r.payment_method, r.unit]
      .filter(Boolean).join(" ").toLowerCase();
    return hay.includes(q);
  });
  const filtering = q !== "" || statusFilter !== "all";
  const visibleRecords = filtering || showAllRecords ? filteredRecords : filteredRecords.slice(0, 5);

  if (checkingSession) {
    return <div style={{ background: C.bg, minHeight: "100vh" }} />;
  }

  if (!session) {
    return <Auth onSignedIn={() => {}} />;
  }

  // New farmers, or anyone who hasn't completed verification yet, see the
  // onboarding flow before the dashboard. consent_status is null until they
  // complete it once.
  if (!loading && profile && !profile.consent_status) {
    return (
      <Onboarding
        profile={profile}
        onComplete={() => window.location.reload()}
      />
    );
  }

  if (loading) {
    return (
      <div style={{ background: C.bg, minHeight: "100vh", display: "flex", alignItems: "center", justifyContent: "center" }}>
        <span style={{ fontFamily: "'IBM Plex Sans', sans-serif", color: C.muted }}>Loading...</span>
      </div>
    );
  }

  // Signed in, but no trader profile exists for this account (for example an
  // old saved sign in after the database was reset). Show a clear way out
  // instead of crashing.
  if (!profile) {
    return (
      <div style={{ background: C.bg, minHeight: "100vh", display: "flex", alignItems: "center", justifyContent: "center", padding: 24 }}>
        <div style={{ maxWidth: 360, textAlign: "center" }}>
          <div style={{ fontFamily: "'Space Grotesk', sans-serif", fontSize: 20, fontWeight: 700, color: C.text, marginBottom: 10 }}>
            We could not find your account
          </div>
          <div style={{ fontFamily: "'IBM Plex Sans', sans-serif", fontSize: 14, color: C.muted, lineHeight: 1.5, marginBottom: 20 }}>
            Sign out, then sign in again or create a new account.
          </div>
          <button onClick={() => supabase.auth.signOut()} style={{
            padding: "13px 22px", borderRadius: 10, border: "none", background: C.good, color: "#0e271f",
            fontFamily: "'Space Grotesk', sans-serif", fontSize: 14, fontWeight: 700, cursor: "pointer"
          }}>
            Sign out
          </button>
        </div>
      </div>
    );
  }

  return (
    <div style={{ background: C.bg, minHeight: "100vh", paddingBottom: 40 }}>
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=Space+Grotesk:wght@700&family=IBM+Plex+Sans:wght@400;600&display=swap');
        * { box-sizing: border-box; }
        button { font-family: inherit; }
      `}</style>
      <div style={{ maxWidth: 480, margin: "0 auto", padding: "24px 18px" }}>
        {/* Greeting */}
        <div style={{ textAlign: "center", marginBottom: 22, position: "relative" }}>
          <div style={{ fontFamily: "'Space Grotesk', sans-serif", fontSize: 20, fontWeight: 700, color: C.text }}>
            Welcome back
          </div>
          <div style={{ fontFamily: "'IBM Plex Sans', sans-serif", fontSize: 14, color: C.muted }}>
            {profile?.name || "Farmer"}
          </div>
          <button onClick={() => supabase.auth.signOut()} style={{
            position: "absolute", top: 0, right: 0, background: "none", border: "none",
            color: C.muted, cursor: "pointer", display: "flex", alignItems: "center", gap: 4
          }}>
            <LogOut size={18} />
          </button>
        </div>

        {/* Top-level tabs */}
        <div style={{ display: "flex", gap: 8, marginBottom: 8, background: C.panel, borderRadius: 12, padding: 4 }}>
          {["dashboard", "wallet", "pay", "documents", "business", "market", "privacy"].map(tabKey => (
            <button key={tabKey} onClick={() => setTab(tabKey)} style={{
              flex: 1, padding: "10px 0", borderRadius: 9, border: "none",
              background: tab === tabKey ? C.good : "transparent",
              color: tab === tabKey ? "#0e271f" : C.muted,
              fontFamily: "'Space Grotesk', sans-serif", fontSize: 10.5, fontWeight: 700,
              cursor: "pointer", textTransform: "capitalize"
            }}>
              {tabKey === "business" ? "Business" : tabKey === "market" ? "Market" : t(tabKey, profile.language)}
            </button>
          ))}
        </div>

        {/* Language toggle */}
        <div style={{ display: "flex", justifyContent: "flex-end", marginBottom: 12 }}>
          {["en", "pcm"].map(lang => (
            <button key={lang} onClick={async () => {
              await supabase.from("profiles").update({ language: lang }).eq("id", profile.id);
              setProfile(p => ({ ...p, language: lang }));
            }} style={{
              padding: "4px 10px", fontSize: 11, borderRadius: 6, marginLeft: 6,
              border: `1px solid ${profile.language === lang ? C.good : C.border}`,
              background: profile.language === lang ? C.good : "transparent",
              color: profile.language === lang ? "#0e271f" : C.muted,
              fontFamily: "'IBM Plex Sans', sans-serif", fontWeight: 600, cursor: "pointer"
            }}>
              {lang === "en" ? "English" : "Pidgin"}
            </button>
          ))}
        </div>

        {offlineView && (
          <div style={{ fontFamily: "'IBM Plex Sans', sans-serif", fontSize: 12, color: C.muted, textAlign: "center", marginBottom: 10 }}>
            No network. Showing what was saved on this phone. You can still log trades in Documents.
          </div>
        )}
        <PendingSync profileId={profile.id} onSynced={() => setReloadKey(k => k + 1)} />

        {tab === "wallet" ? (
          <WalletScreen profileId={profile.id} email={session.user.email} language={profile.language} />
        ) : tab === "pay" ? (
          <TradePayments profileId={profile.id} language={profile.language} />
        ) : tab === "business" ? (
          <>
            <LoanRequestCard profileId={profile.id} />
            <div style={{ height: 20 }} />
            <LoansCard />
            <Batches profileId={profile.id} />
          </>
        ) : tab === "market" ? (
          <MarketPrices profileId={profile.id} canSubmit={true} />
        ) : tab === "privacy" ? (
          <ConsentCenter />
        ) : tab === "documents" ? (
          <>
            <ManualTradeEntry profileId={profile.id} ownPhone={profile.phone} language={profile.language} onSaved={() => setReloadKey(k => k + 1)} />
            <div style={{ height: 20 }} />
            <DocumentUpload profileId={profile.id} ownPhone={profile.phone} language={profile.language} onRecordsAdded={() => setReloadKey(k => k + 1)} />
          </>
        ) : (
        <>
        {/* Score */}
        <ScoreCard profile={profile} language={profile.language} />
        <div style={{ height: 22 }} />

        {/* What are you here for */}
        <div style={{ textAlign: "center", fontFamily: "'IBM Plex Sans', sans-serif", fontSize: 13, color: C.muted, marginBottom: 10 }}>
          What do you want to see?
        </div>
        <BigToggle type={type} setType={setType} />
        <div style={{ height: 22 }} />

        {/* Money in / out */}
        <div style={{ display: "flex", gap: 12 }}>
          <MoneyCard inFlow label="Money you got" amount={`₦${moneyIn.toLocaleString()}`} icon={<Coins size={26} color={C.good} />} />
          <MoneyCard label="Money you spent" amount={`₦${moneyOut.toLocaleString()}`} icon={<Coins size={26} color={C.warn} />} />
        </div>
        <div style={{ height: 22 }} />

        {profile.score_status === "scored" && <BorrowCard score={score} language={profile.language} />}
        {profile.score_status === "scored" && <div style={{ height: 22 }} />}

        <SafeToBorrow profileId={profile.id} refreshKey={reloadKey} />
        <div style={{ height: 22 }} />

        <Receivables profileId={profile.id} traderName={profile.name} refreshKey={reloadKey} onChanged={() => setReloadKey(k => k + 1)} />
        <BankStatement profileId={profile.id} refreshKey={reloadKey} onChanged={() => setReloadKey(k => k + 1)} />

        {/* Records */}
        <div style={{ background: C.panel, border: `1px solid ${C.border}`, borderRadius: 14, padding: "16px 18px" }}>
          <div style={{ fontFamily: "'Space Grotesk', sans-serif", fontSize: 15, fontWeight: 700, color: C.text, marginBottom: 6 }}>
            What you did recently
          </div>
          {records.length > 0 && (
            <div style={{ margin: "6px 0 4px" }}>
              <input
                value={search}
                onChange={e => setSearch(e.target.value)}
                placeholder="Search by name, item, amount or date"
                style={{
                  width: "100%", padding: "10px 12px", borderRadius: 10, border: `1px solid ${C.border}`,
                  background: C.bg, color: C.text, fontFamily: "'IBM Plex Sans', sans-serif", fontSize: 14, marginBottom: 8
                }}
              />
              <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                {[["all", "All"], ["pending", "Waiting"], ["confirmed", "Confirmed"], ["disputed", "Disputed"]].map(([k, lab]) => (
                  <button key={k} onClick={() => setStatusFilter(k)} style={{
                    padding: "6px 12px", borderRadius: 8, fontSize: 12.5,
                    border: `1px solid ${statusFilter === k ? C.good : C.border}`,
                    background: statusFilter === k ? C.good : "transparent",
                    color: statusFilter === k ? "#0e271f" : C.muted,
                    fontFamily: "'IBM Plex Sans', sans-serif", fontWeight: 600, cursor: "pointer"
                  }}>{lab}</button>
                ))}
              </div>
            </div>
          )}
          {visibleRecords.map((r) => (
            <TradeRecordRow key={r.id} r={r} ownPhone={profile.phone} language={profile.language} onChanged={() => setReloadKey(k => k + 1)} />
          ))}
          {records.length > 0 && filteredRecords.length === 0 && (
            <div style={{ fontFamily: "'IBM Plex Sans', sans-serif", fontSize: 13, color: C.muted, padding: "12px 0" }}>
              Nothing matches your search.
            </div>
          )}
          {!filtering && filteredRecords.length > 5 && (
            <button onClick={() => setShowAllRecords(!showAllRecords)} style={{
              marginTop: 10, padding: "8px 14px", borderRadius: 8, border: `1px solid ${C.border}`, background: "transparent",
              color: C.text, fontFamily: "'IBM Plex Sans', sans-serif", fontSize: 12.5, fontWeight: 600, cursor: "pointer"
            }}>
              {showAllRecords ? "Show fewer" : `Show all ${filteredRecords.length}`}
            </button>
          )}
          {records.length === 0 && (
            <div style={{ fontFamily: "'IBM Plex Sans', sans-serif", fontSize: 13, color: C.muted, padding: "12px 0" }}>
              Nothing recorded yet. Go to Documents to log your first sale.
            </div>
          )}
        </div>
        <div style={{ height: 22 }} />

        <MyBuyers records={records} />
        <div style={{ height: 22 }} />

        <TradeNetworkCard refreshKey={reloadKey} />
        <div style={{ height: 22 }} />

        <BusinessReport records={records} profile={profile} scoreText={profile && profile.score_status === "scored" ? String(score) : ""} />
        <div style={{ height: 22 }} />

        <PassportCard />
        <div style={{ height: 22 }} />

        <GroupCard members={group} />
        <div style={{ height: 22 }} />

        {/* Checklist — livestock only */}
        {type === "livestock" && (
          <div style={{ background: C.panel, border: `1px solid ${C.border}`, borderRadius: 14, padding: "16px 18px" }}>
            <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 6 }}>
              <ShieldCheck size={20} color={C.good} />
              <span style={{ fontFamily: "'Space Grotesk', sans-serif", fontSize: 15, fontWeight: 700, color: C.text }}>
                Keep your birds healthy
              </span>
            </div>
            <div style={{ fontFamily: "'IBM Plex Sans', sans-serif", fontSize: 12.5, color: C.muted, marginBottom: 8 }}>
              Tap to mark done
            </div>
            {items.map((item) => <ChecklistRow key={item.id} item={item} onToggle={() => toggleItem(item.id, item.done)} />)}
          </div>
        )}
        <div style={{ height: 22 }} />

        {/* Encouragement */}
        <div style={{ textAlign: "center", fontFamily: "'IBM Plex Sans', sans-serif", fontSize: 13.5, color: C.muted, padding: "0 12px" }}>
          {t("encouragement", profile.language)}
        </div>
        </>
        )}
      </div>
    </div>
  );
}
