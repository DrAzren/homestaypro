"use client";

import * as React from "react";

/**
 * Returns the value, or the last non-empty one while it is momentarily empty —
 * so a dialog or drawer can keep showing its record while it animates out.
 */
export function useLast<T>(value: T | null | undefined): T | null | undefined {
  const [last, setLast] = React.useState(value);
  if (value != null && value !== last) setLast(value);
  return value ?? last;
}

/**
 * Runs `reset` during render whenever `key` changes (React's "adjust state when a prop changes"
 * pattern), so a form is re-initialised before it paints instead of one frame later.
 */
export function useResetOn<K>(key: K, reset: (key: K) => void): void {
  const [prev, setPrev] = React.useState<K | typeof UNSET>(UNSET);
  if (prev !== key) {
    setPrev(key);
    reset(key);
  }
}

const UNSET = Symbol("unset");
