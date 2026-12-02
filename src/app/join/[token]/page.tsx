import type { Metadata } from "next";
import { Suspense } from "react";
import { JoinInvite } from "@/components/boards/JoinInvite";

export const metadata: Metadata = { title: "Join a board - Make IT" };

async function Join({ params }: { params: PageProps<"/join/[token]">["params"] }) {
  const { token } = await params;
  return <JoinInvite token={token} />;
}

export default function JoinPage(props: PageProps<"/join/[token]">) {
  return (
    <Suspense
      fallback={
        <main className="flex min-h-screen items-center justify-center text-sm text-zinc-600">
          Joining the board…
        </main>
      }
    >
      <Join params={props.params} />
    </Suspense>
  );
}
