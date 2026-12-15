import type { Metadata } from "next";
import { Suspense } from "react";
import { PropertyDetailScreen } from "./screen";

export const metadata: Metadata = { title: "Property" };
export const instant = false;

export default function Page() {
  // The screen reads the id with useParams, which suspends on a dynamic route.
  return (
    <Suspense fallback={null}>
      <PropertyDetailScreen />
    </Suspense>
  );
}
