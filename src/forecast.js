// "Safe to borrow": a simple, explainable estimate from the trader's own records.
// Only buyer confirmed sales count as money coming in. Money spent always counts.
// The result is guidance, not a loan offer.

const DAY = 86400000;
const CONFIRMED = ["confirmed", "verified"];
const MONTHLY_COST = 0.05; // room for about 5% a month in interest and fees (an assumption)

export function cashIn(r) {
  // A credit sale only counts as money received for the part already paid.
  return r.payment_method === "credit" ? Number(r.amount_paid || 0) : Number(r.amount || 0);
}

function weekStart(dateStr) {
  const d = new Date(String(dateStr).slice(0, 10) + "T00:00:00Z");
  const day = (d.getUTCDay() + 6) % 7; // Monday = 0
  return d.getTime() - day * DAY;
}

function quantile(sortedAsc, q) {
  if (sortedAsc.length === 0) return 0;
  const pos = (sortedAsc.length - 1) * q;
  const lo = Math.floor(pos), hi = Math.ceil(pos);
  return sortedAsc[lo] + (sortedAsc[hi] - sortedAsc[lo]) * (pos - lo);
}

export function computeSafeBorrow(records, nowMs = Date.now()) {
  const todayStr = new Date(nowMs).toISOString().slice(0, 10);
  const thisWeek = weekStart(todayStr);
  const firstAllowed = thisWeek - 12 * 7 * DAY; // last 12 complete weeks
  const list = (records || []).filter(r => {
    const w = weekStart(r.record_date);
    return w >= firstAllowed && w < thisWeek;
  });

  const inbound = list.filter(r => r.direction === "in" && r.record_type === "sale" && CONFIRMED.includes(r.verification_status));
  const pendingSales = (records || []).filter(r => r.direction === "in" && r.record_type === "sale" && (r.verification_status || "pending") === "pending");
  const outbound = list.filter(r => r.direction === "out");

  const all = inbound.concat(outbound);
  const overdue = (records || []).filter(r =>
    r.payment_method === "credit" && r.record_type === "sale" && r.direction === "in" &&
    r.due_date && r.due_date < todayStr && Number(r.amount_paid || 0) < Number(r.amount || 0)
  ).reduce((s, r) => s + (Number(r.amount) - Number(r.amount_paid || 0)), 0);

  const base = {
    ready: false, weeksUsed: 0, confirmedSales: inbound.length, pendingCount: pendingSales.length,
    pendingValue: pendingSales.reduce((s, r) => s + Number(r.amount || 0), 0), overdue, needs: [],
  };

  if (all.length === 0) {
    base.needs.push("Record and confirm some sales first.");
    return base;
  }

  const firstWeek = Math.min(...all.map(r => weekStart(r.record_date)));
  const weeksUsed = Math.round((thisWeek - firstWeek) / (7 * DAY));
  const net = new Array(weeksUsed).fill(0);
  inbound.forEach(r => { net[Math.round((weekStart(r.record_date) - firstWeek) / (7 * DAY))] += cashIn(r); });
  outbound.forEach(r => { net[Math.round((weekStart(r.record_date) - firstWeek) / (7 * DAY))] -= Number(r.amount || 0); });

  base.weeksUsed = weeksUsed;
  if (inbound.length < 3) base.needs.push(`${3 - inbound.length} more confirmed sale${3 - inbound.length === 1 ? "" : "s"}`);
  if (weeksUsed < 4) base.needs.push(`${4 - weeksUsed} more week${4 - weeksUsed === 1 ? "" : "s"} of history`);
  if (base.needs.length) return base;

  const sorted = net.slice().sort((a, b) => a - b);
  const p25 = quantile(sorted, 0.25);
  const median = quantile(sorted, 0.5);
  const p75 = quantile(sorted, 0.75);
  const safeWeekly = Math.max(0, p25) * 0.5; // half of a weak week

  const terms = [30, 60, 90].map(days => {
    const capacity = safeWeekly * (days / 7);
    const amount = capacity / (1 + MONTHLY_COST * (days / 30));
    return { days, amount: Math.floor(amount / 5000) * 5000 };
  });

  let trend = "steady";
  if (weeksUsed >= 8) {
    const recent = net.slice(-4).reduce((a, b) => a + b, 0);
    const before = net.slice(-8, -4).reduce((a, b) => a + b, 0);
    if (before > 0 && recent > before * 1.15) trend = "up";
    else if (before > 0 && recent < before * 0.85) trend = "down";
    else if (before <= 0 && recent > 0) trend = "up";
  }

  return { ...base, ready: true, median, p25, p75, safeWeekly, terms, trend };
}
