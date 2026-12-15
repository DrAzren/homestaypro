import { create } from "zustand";
import type { HomaAnswer } from "@/lib/homa/engine";

export interface HomaMessage {
  id: string;
  role: "user" | "homa";
  /** The question (user) — answers carry `answer` instead. */
  text?: string;
  answer?: HomaAnswer;
}

/** Conversation for the current visit. Kept in memory only: it is never stored or sent anywhere. */
export const useHoma = create<{ messages: HomaMessage[]; thinking: boolean }>(() => ({ messages: [], thinking: false }));
