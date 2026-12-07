// Netlify Function: lender-api
// Public REST API for lenders. Reached at /api/v1/* (see netlify.toml redirect).
// Auth: Authorization: Bearer yl_live_xxxxxxxx  (key created in the Lender dashboard)
//
// Environment variables: SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY
//
// Every call is limited to traders who have said yes to this lender, and every
// call is written to the trader's audit log by the database functions.

const crypto = require("crypto");

const json = (statusCode, body) => ({
  statusCode,
  headers: { "Content-Type": "application/json", "Cache-Control": "no-store" },
  body: JSON.stringify(body),
});

async function rpc(name, args) {
  const res = await fetch(`${process.env.SUPABASE_URL}/rest/v1/rpc/${name}`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      apikey: process.env.SUPABASE_SERVICE_ROLE_KEY,
      Authorization: `Bearer ${process.env.SUPABASE_SERVICE_ROLE_KEY}`,
    },
    body: JSON.stringify(args),
  });
  const text = await res.text();
  let data = null;
  try { data = text ? JSON.parse(text) : null; } catch (e) { data = null; }
  if (!res.ok) {
    const err = new Error((data && data.message) || "Request failed");
    err.pg = data;
    err.status = res.status;
    throw err;
  }
  return data;
}

exports.handler = async (event) => {
  try {
    const auth = event.headers.authorization || event.headers.Authorization || "";
    const m = auth.match(/^Bearer\s+(yl_live_[a-f0-9]{64})$/);
    if (!m) return json(401, { error: "Missing or invalid API key. Use: Authorization: Bearer yl_live_..." });

    const hash = crypto.createHash("sha256").update(m[1]).digest("hex");
    const lenderId = await rpc("_api_lender_for_hash", { p_hash: hash });
    if (!lenderId) return json(401, { error: "Invalid or revoked API key." });

    const path = (event.path || "")
      .replace(/^\/api\/v1/, "")
      .replace(/^\/\.netlify\/functions\/lender-api/, "")
      .replace(/\/+$/, "");
    const parts = path.split("/").filter(Boolean);
    const method = event.httpMethod;

    let body = {};
    if (method === "POST") {
      try { body = event.body ? JSON.parse(event.body) : {}; }
      catch (e) { return json(400, { error: "Body must be valid JSON." }); }
    }

    const uuid = /^[0-9a-f-]{36}$/i;

    if (method === "GET" && parts[0] === "traders" && parts.length === 1) {
      return json(200, { data: await rpc("_lender_portfolio", { p_lid: lenderId }) });
    }
    if (method === "GET" && parts[0] === "traders" && parts.length === 2 && uuid.test(parts[1])) {
      return json(200, { data: await rpc("_lender_trader_report", { p_lid: lenderId, p_profile_id: parts[1] }) });
    }
    if (method === "POST" && parts[0] === "access-requests" && parts.length === 1) {
      if (!body.phone) return json(400, { error: "phone is required." });
      return json(200, await rpc("_lender_request_access", { p_lid: lenderId, p_phone: String(body.phone) }));
    }
    if (method === "POST" && parts[0] === "loans" && parts.length === 1) {
      const need = ["trader_id", "principal", "total_repayable", "disbursed_on", "installments"];
      const missing = need.filter((k) => body[k] === undefined || body[k] === null);
      if (missing.length) return json(400, { error: `Missing: ${missing.join(", ")}` });
      if (!Array.isArray(body.installments)) return json(400, { error: "installments must be an array of {due_date, amount}." });
      return json(201, await rpc("_lender_record_loan", {
        p_lid: lenderId,
        p_profile_id: body.trader_id,
        p_principal: body.principal,
        p_total: body.total_repayable,
        p_disbursed_on: body.disbursed_on,
        p_purpose: body.purpose || null,
        p_installments: body.installments,
      }));
    }
    if (method === "POST" && parts[0] === "loans" && parts.length === 3 && uuid.test(parts[1]) && parts[2] === "repayments") {
      if (body.amount === undefined || !body.paid_on) return json(400, { error: "amount and paid_on are required." });
      return json(201, await rpc("_lender_record_repayment", {
        p_lid: lenderId, p_loan_id: parts[1], p_amount: body.amount, p_paid_on: body.paid_on,
      }));
    }
    if (method === "POST" && parts[0] === "loans" && parts.length === 3 && uuid.test(parts[1]) && parts[2] === "status") {
      if (!body.status) return json(400, { error: "status is required (active or defaulted)." });
      return json(200, await rpc("_lender_set_loan_status", { p_lid: lenderId, p_loan_id: parts[1], p_status: body.status }));
    }

    return json(404, { error: "Not found. See API_DOCS.md for endpoints." });
  } catch (e) {
    // Database rule messages (for example "No permission for this trader.") are safe to show.
    if (e.pg && e.pg.code === "P0001") return json(400, { error: e.message });
    console.error("lender-api error", e.message);
    return json(500, { error: "Something went wrong." });
  }
};
