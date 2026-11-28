import type { Metadata } from "next";
import { AuthCallback } from "@/components/boards/AuthCallback";

export const metadata: Metadata = { title: "Signing in - REA" };

export default function AuthCallbackPage() {
  return <AuthCallback />;
}
