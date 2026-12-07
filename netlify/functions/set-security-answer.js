// Netlify Function: set-security-answer
// File path in your repo: netlify/functions/set-security-answer.js
//
// Called once during onboarding to save a trader's security question and
// a bcrypt hash of their answer, used later by reset-pin.js. The answer
// itself is never stored in plain text.

const { createClient } = require("@supabase/supabase-js");
const bcrypt = require("bcryptjs");

exports.handler = async (event) => {
  if (event.httpMethod !== "POST") {
    return { statusCode: 405, body: JSON.stringify({ error: "Method not allowed" }) };
  }

  try {
    const { profile_id, question, answer } = JSON.parse(event.body);

    if (!profile_id || !question || !answer) {
      return { statusCode: 400, body: JSON.stringify({ error: "Missing required fields." }) };
    }

    const answerHash = await bcrypt.hash(answer.trim().toLowerCase(), 10);
    const supabase = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY);

    const { error } = await supabase
      .from("profiles")
      .update({ security_question: question, security_answer_hash: answerHash })
      .eq("id", profile_id);

    if (error) {
      return { statusCode: 500, body: JSON.stringify({ error: "Could not save security question." }) };
    }

    return { statusCode: 200, body: JSON.stringify({ success: true }) };
  } catch (err) {
    return { statusCode: 500, body: JSON.stringify({ error: err.message || "Unexpected error." }) };
  }
};
