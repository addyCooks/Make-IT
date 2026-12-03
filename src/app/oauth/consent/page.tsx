import type { Metadata } from "next";
import { Suspense } from "react";
import { LoadingScreen } from "@/components/loader/LoadingScreen";
import { ConsentScreen } from "@/components/oauth/ConsentScreen";
import { isAuthorizationId } from "@/lib/oauth/consent";

export const metadata: Metadata = {
  title: "Allow access - Make IT",
  robots: { index: false, follow: false },
};

async function Consent({
  searchParams,
}: {
  searchParams: PageProps<"/oauth/consent">["searchParams"];
}) {
  const { authorization_id: id } = await searchParams;
  return <ConsentScreen authorizationId={isAuthorizationId(id) ? id : null} />;
}

export default function ConsentPage(props: PageProps<"/oauth/consent">) {
  return (
    <Suspense fallback={<LoadingScreen label="Checking the request…" />}>
      <Consent searchParams={props.searchParams} />
    </Suspense>
  );
}
