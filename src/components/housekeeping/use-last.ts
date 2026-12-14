"use client";

import * as React from "react";

/**
 * Returns the value, or the last defined one while it is momentarily undefined —
 * so a drawer can keep showing its record while it animates out.
 */
export function useLast<T>(value: T | undefined): T | undefined {
  const [last, setLast] = React.useState(value);
  if (value !== undefined && value !== last) setLast(value);
  return value ?? last;
}
