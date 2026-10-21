import { Suspense } from "react";
import { notFound, redirect } from "next/navigation";
import { requireStudent } from "@/lib/auth/dal";
import { getPlayerData } from "@/lib/tests/data";
import { Loading } from "@/app/ui";
import { Player } from "./Player";

type Params = Promise<{ attemptId: string }>;

export default function AttemptPage({ params }: { params: Params }) {
  return (
    <Suspense fallback={<Loading />}>
      <Attempt params={params} />
    </Suspense>
  );
}

async function Attempt({ params }: { params: Params }) {
  const { attemptId } = await params;
  const { user, profile } = await requireStudent(`/attempts/${attemptId}`);
  if (!/^[0-9a-f-]{36}$/i.test(attemptId)) notFound();
  const data = await getPlayerData(attemptId, user.id);
  if (!data) notFound();
  if (data.submitted) redirect(`/attempts/${attemptId}/report`);
  return <Player data={data} lang={profile.preferredLanguage} />;
}
