import { NextResponse } from "next/server";
import { getGateway } from "@/lib/billing/gateway";

/**
 * Starts a subscription checkout. While no payment gateway is connected this
 * always answers 501 and nothing is charged or changed — see
 * src/lib/billing/gateway.ts for how to connect one.
 */
export async function POST() {
  const gateway = getGateway();
  if (!gateway) {
    return NextResponse.json(
      {
        error: "not_configured",
        message: "Online payment is not connected. No charge was made and the plan has not changed.",
      },
      { status: 501 },
    );
  }
  // A connected gateway must authenticate the caller and create the session here
  // (steps 3–4 in src/lib/billing/gateway.ts). Deliberately not implemented yet.
  return NextResponse.json({ error: "not_implemented" }, { status: 501 });
}
