// Netlify Function: paystack-bill-payment
// File path in your repo: netlify/functions/paystack-bill-payment.js
//
// IMPORTANT CORRECTION: Paystack itself does not sell airtime, data,
// electricity, or TV subscriptions directly, it processes card/bank
// payments and transfers. Actual bill payment (the commission-earning
// part discussed earlier) needs a biller aggregator like VTPass or Baxi.
// This function is written against VTPass, since it's the most commonly
// used aggregator for this in Nigeria and has a straightforward API.
//
// Environment variables needed (Netlify dashboard -> Environment variables):
//   VTPASS_API_KEY, VTPASS_SECRET_KEY, VTPASS_PUBLIC_KEY (from vtpass.com
//   after signing up as a reseller/merchant, sandbox credentials work for
//   testing before going live)
//   SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY (same as paystack-transfer.js)
//
// VTPass sandbox base URL: https://sandbox.vtpass.com/api
// VTPass live base URL: https://vtpass.com/api

const { createClient } = require("@supabase/supabase-js");

const VTPASS_BASE_URL = process.env.VTPASS_ENV === "live"
  ? "https://vtpass.com/api"
  : "https://sandbox.vtpass.com/api";

// Maps our biller_type to VTPass's service identifiers. VTPass has many
// specific billers per category (e.g. multiple electricity discos); this
// covers the most common ones as a starting point.
const SERVICE_ID_MAP = {
  airtime: "mtn", // trader's network should really be selected explicitly;
                   // defaulting to MTN here, refine once you know your
                   // pilot traders' networks
  data: "mtn-data",
  electricity: "ikeja-electric",
  tv_subscription: "dstv",
  education: "waec", // WAEC result checker PIN; VTPass also offers JAMB
                      // and NECO under separate service IDs, add as needed
  insurance: "ui-insure", // VTPass's third-party motor insurance product;
                           // confirm exact serviceID in their live catalog
                           // before going live, aggregator service IDs can
                           // change and are best pulled from their
                           // /service-categories endpoint rather than
                           // hardcoded long-term
};

exports.handler = async (event) => {
  if (event.httpMethod !== "POST") {
    return { statusCode: 405, body: JSON.stringify({ error: "Method not allowed" }) };
  }

  try {
    const { profile_id, wallet_id, biller_type, customer_reference, amount_kobo } = JSON.parse(event.body);

    if (!profile_id || !wallet_id || !biller_type || !customer_reference || !amount_kobo) {
      return { statusCode: 400, body: JSON.stringify({ error: "Missing required fields." }) };
    }

    const supabase = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY);

    const { data: wallet } = await supabase.from("wallets").select("*").eq("id", wallet_id).single();
    if (!wallet || wallet.status !== "active") {
      return { statusCode: 403, body: JSON.stringify({ error: "Wallet is not active yet." }) };
    }
    if (wallet.balance_kobo < amount_kobo) {
      return { statusCode: 400, body: JSON.stringify({ error: "Insufficient balance." }) };
    }

    const serviceId = SERVICE_ID_MAP[biller_type];
    if (!serviceId) {
      return { statusCode: 400, body: JSON.stringify({ error: "Unsupported bill type." }) };
    }

    // 1. Record pending transaction and bill_payment rows first
    const { data: txRow, error: txError } = await supabase
      .from("transactions")
      .insert({
        wallet_id,
        profile_id,
        direction: "debit",
        amount_kobo,
        category: "bill_payment",
        status: "pending",
        narration: `${biller_type} payment`,
      })
      .select()
      .single();

    if (txError) {
      return { statusCode: 500, body: JSON.stringify({ error: "Could not record transaction." }) };
    }

    await supabase.from("bill_payments").insert({
      transaction_id: txRow.id,
      profile_id,
      biller_type,
      biller_name: serviceId,
      customer_reference,
      amount_kobo,
      status: "pending",
    });

    // 2. Call VTPass to actually pay the bill
    const requestId = `yieldline-${txRow.id}-${Date.now()}`;
    const vtpassRes = await fetch(`${VTPASS_BASE_URL}/pay`, {
      method: "POST",
      headers: {
        "api-key": process.env.VTPASS_API_KEY,
        "secret-key": process.env.VTPASS_SECRET_KEY,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        request_id: requestId,
        serviceID: serviceId,
        billersCode: customer_reference,
        variation_code: undefined, // required for some services (e.g. cable TV bouquets); refine per biller
        amount: amount_kobo / 100,
        phone: customer_reference,
      }),
    });
    const vtpassData = await vtpassRes.json();

    const succeeded = vtpassData.code === "000";

    await supabase.from("transactions").update({
      status: succeeded ? "success" : "failed",
      provider_reference: requestId,
      completed_at: new Date().toISOString(),
    }).eq("id", txRow.id);

    await supabase.from("bill_payments").update({
      status: succeeded ? "success" : "failed",
    }).eq("transaction_id", txRow.id);

    if (!succeeded) {
      return { statusCode: 400, body: JSON.stringify({ error: vtpassData.response_description || "Bill payment failed." }) };
    }

    // 3. Deduct from wallet balance on success
    await supabase.from("wallets").update({
      balance_kobo: wallet.balance_kobo - amount_kobo,
      updated_at: new Date().toISOString(),
    }).eq("id", wallet_id);

    return { statusCode: 200, body: JSON.stringify({ success: true, reference: requestId }) };
  } catch (err) {
    return { statusCode: 500, body: JSON.stringify({ error: err.message || "Unexpected error." }) };
  }
};
