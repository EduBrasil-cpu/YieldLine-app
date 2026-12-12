// Netlify Function: parse-trade-document
// File path in your repo: netlify/functions/parse-trade-document.js
//
// Uses Google's Gemini API instead of Claude's, specifically because
// Gemini offers a genuinely free tier (no card required) generous enough
// for pilot-stage document parsing: 1,500 requests/day on Gemini 1.5/2.0
// Flash as of this writing. Same extraction logic and output shape as
// before, only the model call differs, so nothing else in the app
// (DocumentUpload.jsx, the records table) needs to change.
//
// Environment variables needed (Netlify dashboard):
//   GEMINI_API_KEY — from aistudio.google.com, sign in with any Google
//     account, click "Get API key", no card needed for the free tier
//   SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY — same as other functions
//
// NOTE: free-tier usage may be used by Google to improve their models
// unless you opt out in AI Studio settings. Worth checking that setting
// once real trader documents start flowing through this, since receipts
// may contain personal information.

const { createClient } = require("@supabase/supabase-js");

const EXTRACTION_PROMPT = `You are extracting structured trade data from a document for Yieldline, an agricultural trader credit platform. The document may be a receipt, invoice, delivery note, or bank statement excerpt.

Extract every distinct trade transaction you can identify. For each one, determine:
- vertical: "grain" or "livestock" (best guess from context; if unclear, use "grain")
- record_type: "sale" (money coming in from selling produce) or "input_purchase" (money spent on seed, fertiliser, feed, or other farming inputs)
- input_category: only if record_type is "input_purchase" — one of "seed", "fertiliser", "feed", "other"
- label: a short plain description (e.g. "Maize sale to Alhaji Musa", "Fertiliser purchase")
- amount: the naira amount as a plain number, no currency symbols or commas
- record_date: in YYYY-MM-DD format if a date is present, otherwise null
- counterparty: the other party's name if identifiable, otherwise null
- counterparty_phone: the other party's phone number, digits only, if stated, otherwise null
- quantity: a plain number if the document states how many units were traded, otherwise null
- unit: one of "bags", "kg", "tonnes", "birds", "animals", "crates", "other" if a quantity is stated, otherwise null
- unit_price: the naira price for one unit as a plain number if stated, otherwise null
- payment_method: one of "cash", "transfer", "pos", "mobile_money", "other" if the document says how it was paid, otherwise null

Respond with ONLY valid JSON, no other text, in this exact shape:
{
  "records": [
    { "vertical": "...", "record_type": "...", "input_category": "...", "label": "...", "amount": 0, "record_date": "...", "counterparty": "...", "counterparty_phone": null, "quantity": null, "unit": null, "unit_price": null, "payment_method": null }
  ],
  "transcript": "If the input was spoken audio, the words that were said, translated into plain English. Otherwise an empty string.",
  "narrative": "A 2-3 sentence plain-language summary of what this document shows about the trader's business activity, written for a loan officer who has never met the trader. Do not mention or imply any credit score or lending decision — describe only what the document itself shows."
}

If the document contains no identifiable trade activity, respond with {"records": [], "narrative": "No trade activity could be identified in this document."}`;

exports.handler = async (event) => {
  if (event.httpMethod !== "POST") {
    return { statusCode: 405, body: JSON.stringify({ error: "Method not allowed" }) };
  }

  try {
    const { profile_id, text, image_base64, image_media_type, audio_base64, audio_media_type, preview } = JSON.parse(event.body);

    if (!profile_id || (!text && !image_base64 && !audio_base64)) {
      return { statusCode: 400, body: JSON.stringify({ error: "Provide profile_id and text, an image or audio." }) };
    }

    const today = new Date().toISOString().split("T")[0];
    const parts = [{ text: EXTRACTION_PROMPT + `\n\nToday's date is ${today}. Resolve relative dates such as "yesterday" or "last Friday" against it.` }];
    if (audio_base64) {
      if (audio_base64.length > 4500000) {
        return { statusCode: 413, body: JSON.stringify({ error: "That recording is too long. Keep it under 45 seconds." }) };
      }
      parts.push({ inline_data: { mime_type: audio_media_type || "audio/wav", data: audio_base64 } });
      parts.push({ text: "This is a spoken description of trades. The speaker may use Nigerian Pidgin, Yoruba, Hausa, Igbo or English, and may say amounts like 'fifty thousand', '50k' or 'five hundred thousand naira'. Extract the trades and give a short English transcript." });
    } else if (image_base64) {
      parts.push({ inline_data: { mime_type: image_media_type || "image/jpeg", data: image_base64 } });
      parts.push({ text: "Extract trade data from this document image." });
    } else {
      parts.push({ text: `Extract trade data from this document text:\n\n${text}` });
    }

    const geminiRes = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${process.env.GEMINI_API_KEY}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          contents: [{ parts }],
          generationConfig: { temperature: 0.2, responseMimeType: "application/json" },
        }),
      }
    );

    const geminiData = await geminiRes.json();
    if (geminiData.error) {
      return { statusCode: 500, body: JSON.stringify({ error: geminiData.error.message || "Gemini API error." }) };
    }

    const rawText = geminiData.candidates?.[0]?.content?.parts?.[0]?.text || "{}";
    let parsed;
    try {
      const cleaned = rawText.replace(/```json\s*|\s*```/g, "").trim();
      parsed = JSON.parse(cleaned);
    } catch (e) {
      return { statusCode: 500, body: JSON.stringify({ error: "Could not parse extraction result." }) };
    }

    const supabase = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY);

    const UNITS = ["bags", "kg", "tonnes", "birds", "animals", "crates", "other"];
    const METHODS = ["cash", "transfer", "pos", "mobile_money", "other"];
    const numOrNull = (v) => (v !== null && v !== undefined && v !== "" && !isNaN(Number(v)) && Number(v) > 0 ? Number(v) : null);

    // Preview mode: return what was read so the trader can check and correct
    // it before anything is saved. Nothing is written to the database here.
    if (preview) {
      const proposed = [];
      for (const r of parsed.records || []) {
        const rtype = r.record_type === "input_purchase" ? "input_purchase" : "sale";
        const rdate = r.record_date || new Date().toISOString().split("T")[0];
        const ramount = Number(r.amount) || 0;
        let duplicate = false;
        if (ramount > 0) {
          const { data: existing } = await supabase
            .from("records")
            .select("id")
            .eq("profile_id", profile_id)
            .eq("record_type", rtype)
            .eq("amount", ramount)
            .eq("record_date", rdate)
            .limit(1);
          duplicate = !!(existing && existing.length > 0);
        }
        const qty = numOrNull(r.quantity);
        proposed.push({
          vertical: r.vertical === "livestock" ? "livestock" : "grain",
          record_type: rtype,
          input_category: rtype === "input_purchase" ? (["seed", "fertiliser", "feed", "other"].includes(r.input_category) ? r.input_category : "other") : null,
          label: r.label || "Extracted trade record",
          amount: ramount,
          record_date: rdate,
          counterparty: r.counterparty || "",
          counterparty_phone: String(r.counterparty_phone || "").replace(/\D/g, ""),
          quantity: qty,
          unit: qty && UNITS.includes(r.unit) ? r.unit : null,
          unit_price: numOrNull(r.unit_price),
          payment_method: METHODS.includes(r.payment_method) ? r.payment_method : null,
          duplicate,
        });
      }
      return {
        statusCode: 200,
        body: JSON.stringify({ preview: true, proposed, transcript: parsed.transcript || "", narrative: parsed.narrative || "" }),
      };
    }

    const insertedRecords = [];
    const duplicatesSkipped = [];
    for (const r of parsed.records || []) {
      // Duplicate check: same trader, same type, same amount, same date.
      // The same receipt uploaded twice must not count as two sales.
      const rtype = r.record_type === "input_purchase" ? "input_purchase" : "sale";
      const rdate = r.record_date || new Date().toISOString().split("T")[0];
      const ramount = r.amount || 0;
      const { data: existing } = await supabase
        .from("records")
        .select("id")
        .eq("profile_id", profile_id)
        .eq("record_type", rtype)
        .eq("amount", ramount)
        .eq("record_date", rdate)
        .limit(1);
      if (existing && existing.length > 0) {
        duplicatesSkipped.push({ label: r.label || "Extracted trade record", amount: ramount, record_date: rdate });
        continue;
      }

      const { data, error } = await supabase
        .from("records")
        .insert({
          profile_id,
          vertical: r.vertical === "livestock" ? "livestock" : "grain",
          direction: r.record_type === "input_purchase" ? "out" : "in",
          record_type: r.record_type === "input_purchase" ? "input_purchase" : "sale",
          input_category: r.input_category || null,
          label: r.label || "Extracted trade record",
          amount: r.amount || 0,
          record_date: r.record_date || new Date().toISOString().split("T")[0],
          counterparty_name: r.counterparty || null,
          counterparty_phone: String(r.counterparty_phone || "").replace(/\D/g, "") || null,
          quantity: numOrNull(r.quantity),
          unit: numOrNull(r.quantity) && UNITS.includes(r.unit) ? r.unit : null,
          unit_price: numOrNull(r.unit_price),
          payment_method: METHODS.includes(r.payment_method) ? r.payment_method : null,
          trusted: false,
        })
        .select()
        .single();
      if (!error) insertedRecords.push(data);
    }

    return {
      statusCode: 200,
      body: JSON.stringify({
        records_created: insertedRecords.length,
        duplicates_skipped: duplicatesSkipped.length,
        duplicates: duplicatesSkipped,
        records: insertedRecords,
        narrative: parsed.narrative || "",
      }),
    };
  } catch (err) {
    return { statusCode: 500, body: JSON.stringify({ error: err.message || "Unexpected error." }) };
  }
};
