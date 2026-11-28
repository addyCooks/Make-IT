import type { Metadata } from "next";
import { InterviewsPage } from "@/components/interviews/InterviewsPage";

export const metadata: Metadata = { title: "My practice interviews - REA" };

export default function Page() {
  return <InterviewsPage />;
}
