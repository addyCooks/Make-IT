import type { Metadata } from "next";
import { Suspense } from "react";
import { JoinInvite } from "@/components/boards/JoinInvite";
import { LoadingScreen } from "@/components/loader/LoadingScreen";

export const metadata: Metadata = { title: "Join a board - Make IT" };

async function Join({ params }: { params: PageProps<"/join/[token]">["params"] }) {
  const { token } = await params;
  return <JoinInvite token={token} />;
}

export default function JoinPage(props: PageProps<"/join/[token]">) {
  return (
    <Suspense fallback={<LoadingScreen label="Joining the board…" />}>
      <Join params={props.params} />
    </Suspense>
  );
}
