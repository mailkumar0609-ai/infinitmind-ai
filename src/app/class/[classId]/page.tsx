import { Suspense } from "react";
import { notFound, redirect } from "next/navigation";
import { getSessionUser } from "@/lib/auth/dal";
import { classView } from "@/lib/classServer";
import { MIN_CLASS_SIZE } from "@/lib/classes";
import { Shell, Loading } from "@/app/ui";

export const metadata = { title: "Class | InfiniteMind AI" };

const SLIP: Record<string, string> = {
  sign: "picking the option with the wrong sign",
  powerOfTen: "answers off by a power of ten (units)",
  factorTwo: "answers off by a factor of 2",
  reciprocal: "inverting the formula",
  pi: "missing a π",
  square: "missing a square or square root",
  notTrap: "missing NOT / EXCEPT in the question",
  combinationTrap: "'correct combination' questions",
};

export default function ClassDetail({ params }: { params: Promise<{ classId: string }> }) {
  return (
    <Suspense fallback={<Loading />}>
      <Detail params={params} />
    </Suspense>
  );
}

async function Detail({ params }: { params: Promise<{ classId: string }> }) {
  const { classId } = await params;
  const user = await getSessionUser();
  if (!user) redirect(`/login?next=/class/${classId}`);
  const v = await classView(classId, user.id);
  if (!v) notFound();
  const s = v.summary;
  const card = "flex flex-col gap-2 rounded-2xl border border-zinc-200 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-900";
  return (
    <Shell title={v.name} lang="en">
      <p className="text-sm">
        Join code: <span className="font-mono font-semibold">{v.code}</span> · {s.members} students
      </p>
      {s.hidden ? (
        <p className="text-sm text-zinc-600 dark:text-zinc-400">Class figures appear once {MIN_CLASS_SIZE} students have joined, so no single student can be identified.</p>
      ) : (
        <>
          <section className={card}>
            <h2 className="font-semibold">This week</h2>
            <p className="text-sm">
              {s.activeShare}% of the class did at least one daily mission; {s.avgMissions} missions per student on average.
            </p>
          </section>
          <section className={card}>
            <h2 className="font-semibold">Topics most of the class finds hard</h2>
            {s.weakest.length === 0 ? (
              <p className="text-sm text-zinc-600 dark:text-zinc-400">Not enough shared practice yet.</p>
            ) : (
              <ul className="flex flex-col gap-1 text-sm">
                {s.weakest.map((w) => (
                  <li key={w.name}>
                    {w.name}: average strength {w.avg}% ({w.students} students)
                  </li>
                ))}
              </ul>
            )}
          </section>
          <section className={card}>
            <h2 className="font-semibold">Mistakes many students repeat</h2>
            {s.slips.length === 0 ? (
              <p className="text-sm text-zinc-600 dark:text-zinc-400">No shared pattern yet.</p>
            ) : (
              <ul className="flex flex-col gap-1 text-sm">
                {s.slips.map((x) => (
                  <li key={x.slip}>
                    {SLIP[x.slip] ?? x.slip}: {x.students} students
                  </li>
                ))}
              </ul>
            )}
          </section>
        </>
      )}
    </Shell>
  );
}
