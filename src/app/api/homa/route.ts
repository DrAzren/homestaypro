import { NextResponse } from "next/server";

/**
 * Reserved endpoint for a future language-model provider for Homa.
 *
 * No model is connected, so this endpoint always answers 501 and the app uses
 * the built-in analytics engine (src/lib/homa/engine.ts) instead. It exists so
 * the integration point and its rules are fixed in one place:
 *
 *   1. Authenticate the caller from the Supabase session cookie
 *      (createServerClient + auth.getUser()). Never accept a business id or
 *      figures from the request body.
 *   2. Load the account's rows with that user's session, so Row Level
 *      Security limits the model to data the user is allowed to see.
 *   3. Compute figures with src/lib/calc and src/lib/homa/engine.ts and pass
 *      them to the model as facts (or expose them as tools). The model
 *      phrases and explains; it must not produce numbers of its own.
 *   4. Keep the provider API key in a server-only environment variable.
 *   5. Return the same `HomaAnswer` shape, so the interface is unchanged.
 */
export async function POST() {
  return NextResponse.json(
    {
      error: "not_configured",
      message: "No language model is connected to Homa. Answers are calculated by the built-in analytics engine.",
    },
    { status: 501 },
  );
}
