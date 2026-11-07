/**
 * The welcome walkthrough for a new student (/welcome): what the app does for them, how the plan reaches their target,
 * and what to do in the first days. Deterministic and personal (name, class, target, days to the exam, consent);
 * no AI call, so it is instant, free and never says anything untrue. Returns message keys + values; the page
 * translates them.
 */
import type { MsgKey } from "@/lib/i18n";

export type Stage = "class11" | "class12" | "dropper" | null;

export interface WelcomeInput {
  name: string | null;
  stage: Stage;
  target: number | null;
  daysToExam: number;
  examYear: number;
  /** may take tests (adult, or a parent has approved) */
  tracking: boolean;
  /** has a predicted score already (took the starting test) */
  predicted: boolean;
}

export interface Line {
  key: MsgKey;
  vars?: Record<string, string | number>;
}

export interface Welcome {
  hello: Line;
  intro: Line;
  team: { icon: string; name: MsgKey; does: Line }[];
  loop: Line[];
  stage: Line;
  firstDays: { when: MsgKey; items: Line[] }[];
  habits: MsgKey[];
  /** the one button at the end */
  cta: "consent" | "start_test" | "today";
}

export function welcome(w: WelcomeInput): Welcome {
  const goal: Line = w.target ? { key: "wlIntroTarget", vars: { d: w.daysToExam, y: w.examYear, t: w.target } } : { key: "wlIntroNoTarget", vars: { d: w.daysToExam, y: w.examYear } };
  const t = w.target ?? 0;
  const out: Welcome = {
    hello: (w.name?.trim() ? { key: "wlHelloName", vars: { n: w.name.trim().split(/\s+/)[0] } } : { key: "wlHello" }) as Line,
    intro: goal,
    team: [
      { icon: "🎯", name: "wlPlanner", does: w.target ? { key: "wlPlannerDoesT", vars: { t } } : { key: "wlPlannerDoes" } },
      { icon: "📝", name: "wlExaminer", does: { key: "wlExaminerDoes" } },
      { icon: "📖", name: "wlTeacher", does: { key: "wlTeacherDoes" } },
      { icon: "🧭", name: "wlCoach", does: { key: "wlCoachDoes" } },
      { icon: "🔔", name: "wlReminder", does: { key: "wlReminderDoes" } },
    ],
    loop: [{ key: "wlLoop1" }, { key: "wlLoop2" }, { key: "wlLoop3" }, { key: "wlLoop4" }],
    stage: { key: w.stage === "class11" ? "wlStage11" : w.stage === "class12" ? "wlStage12" : w.stage === "dropper" ? "wlStageDrop" : "wlStageNone" },
    firstDays: [
      {
        when: "wlDay1",
        items: w.tracking
          ? [w.predicted ? { key: "wlD1Done" } : w.target ? { key: "wlD1Test" } : { key: "wlD1TargetTest" }, { key: "wlD1Remind" }]
          : [{ key: "wlD1Consent" }, { key: "wlD1Read" }],
      },
      { when: "wlDay2", items: [{ key: "wlD2Mission" }] },
      { when: "wlDay3", items: [{ key: "wlD3Mock" }] },
    ],
    habits: ["wlHabit1", "wlHabit2", "wlHabit3"],
    cta: !w.tracking ? "consent" : w.predicted ? "today" : "start_test",
  };
  return out;
}
