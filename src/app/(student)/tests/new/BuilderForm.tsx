"use client";

import { useActionState, useState } from "react";
import { buildTest, type BuildState } from "@/app/(student)/tests/actions";
import type { ChapterOption } from "@/lib/tests/builder";
import { t, tf, type Lang } from "@/lib/i18n";
import { ErrorText, buttonCls, inputCls, secondaryButtonCls } from "@/app/ui";
import {
  EXAM_NAMES,
  EXAM_SUBJECTS,
  JEE_MAIN_PATTERN,
  MOCK_PATTERNS,
  MOCK_SCOPES,
  totalQuestions,
  type ExamId,
} from "@/config/neetPattern";

const initial: BuildState = { error: null };

export function BuilderForm(props: {
  lang: Lang;
  /** The student's exam: decides the subjects and the mock on offer. */
  exam?: ExamId;
  chapters: ChapterOption[];
  sizes: number[];
  preselected?: string[];
  /** JEE: number of official JEE Advanced questions per chapter; turns on the choice of level. */
  advanced?: Record<string, number>;
  startAdvanced?: boolean;
}) {
  const { lang, sizes, advanced } = props;
  const [level, setLevel] = useState<"main" | "advanced">(advanced && props.startAdvanced ? "advanced" : "main");
  const chapters = advanced && level === "advanced" ? props.chapters.map((c) => ({ ...c, available: advanced[c.id] ?? 0 })) : props.chapters;
  const exam = props.exam ?? "neet";
  const [state, action, pending] = useActionState(buildTest, initial);
  const [picked, setPicked] = useState<Set<string>>(
    () =>
      new Set(
        (props.preselected ?? []).filter((id) =>
          props.chapters.some((c) => c.id === id && (c.available > 0 || (advanced?.[id] ?? 0) > 0)),
        ),
      ),
  );
  const available = chapters
    .filter((c) => picked.has(c.id))
    .reduce((s, c) => s + c.available, 0);

  const groups = EXAM_SUBJECTS[exam].flatMap((subject) =>
    [11, 12].map((cls) => ({
      key: `${subject}-${cls}`,
      label: `${t(lang, subject)} · ${t(lang, cls === 11 ? "class11" : "class12")}`,
      items: chapters.filter(
        (c) => c.subject === subject && c.ncertClass === cls && c.available > 0,
      ),
    })),
  );

  return (
    <div className="flex flex-col gap-6">
      <ErrorText lang={lang} error={state.error} />

      <form
        action={action}
        className="flex flex-col gap-2 rounded-2xl border border-zinc-200 bg-white shadow-[0_1px_3px_rgba(14,20,64,0.06)] dark:border-zinc-800 dark:bg-zinc-900 p-5"
      >
        <input type="hidden" name="kind" value="mock" />
        <h2 className="text-lg font-semibold text-brand-950 dark:text-white">{t(lang, "buildMock")}</h2>
        <p className="text-sm text-zinc-600 dark:text-zinc-400">
          {t(lang, "buildMockHelp")}
        </p>
        {exam === "jee-main" ? (
          <p className="text-sm">
            {EXAM_NAMES["jee-main"][lang]} · {totalQuestions(JEE_MAIN_PATTERN)} · {JEE_MAIN_PATTERN.durationMin} min
          </p>
        ) : (
        <fieldset className="flex flex-col gap-1 text-sm">
          {MOCK_SCOPES.map((scope) => {
            const m = MOCK_PATTERNS[scope];
            return (
              <label key={scope} className="flex items-center gap-2">
                <input
                  type="radio"
                  name="scope"
                  value={scope}
                  defaultChecked={scope === "full"}
                />
                {scope === "full"
                  ? t(lang, "mockFull")
                  : tf(lang, "mockPart", {
                      s: t(lang, scope),
                      n: totalQuestions(m),
                      m: m.durationMin,
                    })}
              </label>
            );
          })}
        </fieldset>
        )}
        <button
          type="submit"
          disabled={pending}
          className={`${buttonCls} self-start`}
        >
          {pending ? "…" : t(lang, "buildMockStart")}
        </button>
      </form>

      <form
        action={action}
        className="flex flex-col gap-4 rounded-2xl border border-zinc-200 bg-white shadow-[0_1px_3px_rgba(14,20,64,0.06)] dark:border-zinc-800 dark:bg-zinc-900 p-5"
      >
        <input type="hidden" name="kind" value="chapter" />
        <div>
          <h2 className="text-lg font-semibold text-brand-950 dark:text-white">{t(lang, "buildChapter")}</h2>
          <p className="text-sm text-zinc-600 dark:text-zinc-400">
            {t(lang, exam === "jee-main" ? "buildChapterHelpJee" : "buildChapterHelp")}
          </p>
        </div>
        {advanced && (
          <fieldset className="flex flex-col gap-1 text-sm">
            <legend className="mb-1 font-semibold">{t(lang, "buildLevel")}</legend>
            {(["main", "advanced"] as const).map((x) => (
              <label key={x} className="flex min-h-9 items-center gap-2">
                <input type="radio" name="level" value={x} checked={level === x} onChange={() => setLevel(x)} />
                {t(lang, x === "main" ? "buildLevelMain" : "buildLevelAdv")}
              </label>
            ))}
          </fieldset>
        )}
        {groups.map(
          (g) =>
            g.items.length > 0 && (
              <fieldset key={g.key} className="flex flex-col gap-1">
                <legend className="mb-1 text-sm font-semibold">
                  {g.label}
                </legend>
                <div className="grid gap-1 sm:grid-cols-2">
                  {g.items.map((c) => (
                    <label
                      key={c.id}
                      className="flex items-start gap-2 text-sm"
                    >
                      <input
                        type="checkbox"
                        name="chapter"
                        value={c.id}
                        className="mt-1"
                        checked={picked.has(c.id)}
                        onChange={(e) => {
                          const next = new Set(picked);
                          if (e.target.checked) next.add(c.id);
                          else next.delete(c.id);
                          setPicked(next);
                        }}
                      />
                      <span>
                        {c.name}{" "}
                        <span className="text-xs text-zinc-500">
                          ({tf(lang, "availableQs", { n: c.available })})
                        </span>
                      </span>
                    </label>
                  ))}
                </div>
              </fieldset>
            ),
        )}
        <div className="flex flex-wrap items-end gap-3">
          <label className="flex flex-col gap-1 text-sm font-medium">
            {t(lang, "questionCount")}
            <select
              name="count"
              defaultValue={sizes[2] ?? sizes[0]}
              className={inputCls}
            >
              {sizes.map((n) => (
                <option
                  key={n}
                  value={n}
                  disabled={picked.size > 0 && n > available}
                >
                  {n}
                </option>
              ))}
            </select>
          </label>
          <button
            type="submit"
            disabled={pending || available === 0}
            className={buttonCls}
          >
            {pending ? "…" : t(lang, "buildStart")}
          </button>
          {picked.size > 0 && (
            <button
              type="button"
              className={secondaryButtonCls}
              onClick={() => setPicked(new Set())}
            >
              {t(lang, "clearResponse")}
            </button>
          )}
        </div>
      </form>
    </div>
  );
}
