export default function Home() {
  return (
    <main className="mx-auto flex w-full max-w-xl flex-1 flex-col justify-center gap-4 px-6 py-24">
      <p className="text-sm font-medium uppercase tracking-wide text-emerald-700 dark:text-emerald-400">
        InfinitMind AI · Biology beta
      </p>
      <h1 className="text-3xl font-semibold leading-tight">
        Practise what is most likely to come, and know exactly what to fix next.
      </h1>
      <p className="text-zinc-600 dark:text-zinc-400">
        Topic forecasts from past NEET papers, NTA-style marking (+4 / −1), and feedback linked to
        NCERT. Coming soon in English and Hindi.
      </p>
    </main>
  );
}
