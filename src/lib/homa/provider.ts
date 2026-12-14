import { askHoma, type HomaAnswer, type HomaContext } from "./engine";

/**
 * Where Homa's answers come from. Today there is one provider: the built-in
 * analytics engine, which runs in the browser on the account's loaded records.
 *
 * To add a hosted language model later, implement this interface with a
 * provider that calls `POST /api/homa` (see src/app/api/homa/route.ts for the
 * contract). The model must be given figures computed by the functions in
 * `src/lib/calc` — not asked to do arithmetic or recall numbers — and the
 * interface must keep showing which provider produced an answer.
 */
export interface HomaProvider {
  id: "records" | "llm";
  /** Shown next to every answer so users always know what produced it. */
  label: { en: string; ms: string };
  answer(question: string, ctx: HomaContext): Promise<HomaAnswer>;
}

export const recordsProvider: HomaProvider = {
  id: "records",
  label: { en: "Calculated from your records", ms: "Dikira daripada rekod anda" },
  answer: async (question, ctx) => askHoma(question, ctx),
};

export function getHomaProvider(): HomaProvider {
  return recordsProvider;
}
