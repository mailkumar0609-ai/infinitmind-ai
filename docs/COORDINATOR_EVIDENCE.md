# Does the AI coordinator help? — evidence protocol

Written on 2026-11-06, **before any coordinator data existed**. The measures, thresholds and verdict rules below are
fixed; changing them later must be a new dated section in this file, never an edit of this one.

## The question

When the coordinator steps in after a **full mock well below the plan** (`mock_below_plan`) or a **missed checkpoint**
(`checkpoint_missed`), do students do better than if the normal plan had simply continued?

## The comparison group (holdout)

- For those two events, 20% are left to the normal plan with no extra coordinator change and no message: the
  **holdout**. The other 80% get the coordinator: the **act** group.
- Who is held out is decided by a hash of (student, event, day) (`trialArm`, `src/lib/agents/coordinator.ts`): fixed,
  auditable, unrelated to the student's ability or mood. A held-out event is not re-triggered a day later.
- Both groups record the same thing at the moment of the event: the plan's weak chapters and the mock score. So both
  groups are measured on the same kind of chapters.
- **Never held out**: a student's own request, missed days, a burnout warning. These always get help; they are reported
  only as before/after figures and labelled as such (no comparison group, so no claim of cause).
- The holdout still gets the full normal plan (daily missions on weak chapters, revision, mocks). Nobody loses the
  plan; the holdout only lacks the extra coordinator change.

## Measures (a window counts only when it is complete)

| Measure | What | Window |
|---|---|---|
| **chapter_accuracy (primary)** | accuracy on the event's weak chapters after minus before, in points | 28 days before vs 14 days after; at least 5 answers in each |
| next_mock | next full mock minus the mock that triggered the event (marks out of 720) | within 28 days |
| missions_done | daily missions completed | 7 days after |

## Analysis (`scripts/ml/coordinator_impact.py`, weekly in the pipeline)

- Effect = mean(act) − mean(holdout).
- 90% interval by bootstrap (2,000 resamples, fixed seed) that resamples **students**, so one student's many events
  count as one student's evidence.
- Missing outcomes (too few answers) are counted per group and published: if one group drops out more, readers see it.

## Verdicts

- **collecting**: fewer than 30 trials in either group.
- **helps**: the whole 90% interval is above 0.
- **hurts**: the whole 90% interval is below 0.
- **no clear difference**: otherwise.

## Safety rule

If the **primary** measure says **hurts** for an event, the analysis writes `experiment_state coordinator_<event> = off`
and the coordinator stops that change for everyone (`trialArm` returns `off`). Turning it back on needs a new, dated
section here explaining why.

## Publication

`/coordinator-record` shows every row, including "no clear difference" and "hurts", the number of trials in each group,
the missing counts, and the before/after figures for the events that are never held out. No student data is published,
only counts and averages.

## What this cannot show

- Effects smaller than the interval can detect with the trials so far.
- Long-term effects on the real NEET score (that needs results after the exam).
- The effect of changes a student asked for (no comparison group by design).
