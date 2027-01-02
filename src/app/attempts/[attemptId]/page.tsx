import { Suspense } from "react";
import { notFound, redirect } from "next/navigation";
import { requireStudent } from "@/lib/auth/dal";
import { getPlayerData } from "@/lib/tests/data";
import { roundOf } from "@/lib/journeyServer";
import { Loading } from "@/app/ui";
import { Player } from "./Player";
import { after } from "next/server";
import { translateAttemptQuestions } from "@/lib/agent/translateServer";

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
  if (await roundOf(attemptId)) redirect(`/journey/play/${attemptId}`);
  let data = await getPlayerData(attemptId, user.id);
  if (!data) notFound();
  if (data.submitted) redirect(`/attempts/${attemptId}/report`);
  // Hindi-medium: questions not yet in Hindi are translated now (checked twice); a short test waits for them, a long one
  // gets them on the next open
  if (profile.preferredLanguage === "hi" && data.questions.some((q) => !q.stemHi)) {
    const job = translateAttemptQuestions(attemptId).catch(() => null);
    const done = await Promise.race([job.then(() => true), new Promise<boolean>((r) => setTimeout(() => r(false), 12_000))]);
    if (done) data = (await getPlayerData(attemptId, user.id)) ?? data;
    else after(() => job);
  }
  return <Player data={data} lang={profile.preferredLanguage} />;
}
