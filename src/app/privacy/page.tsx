import type { Metadata } from "next";
import { PrivacyPage } from "@/components/privacy/PrivacyPage";

export const metadata: Metadata = {
  title: "Privacy - Make IT",
  description:
    "What Make IT keeps about you, who else handles it, and how to delete it. No ads, no tracking, never sold.",
};

export default function Privacy() {
  return <PrivacyPage />;
}
