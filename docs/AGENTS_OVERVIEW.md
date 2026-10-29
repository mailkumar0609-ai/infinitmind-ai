# InfiniteMind AI — the agents

The product is a loop of agents. Each owns one job, writes its result to the database, and the next agent reads it.
Marks and answer keys are never decided by an LLM (CLAUDE.md rules 2 and 5).

```
             ┌────────────── every morning 06:00 IST (cron) or when the student opens /today ──────────────┐
             ▼                                                                                              │
  Study Agent ── decides today's mission (focus concepts, retries of old mistakes, mock day) ── builds test  │
             │                                                                                              │
             ▼                                                                                              │
  Student takes the test (player)                                                                           │
             ▼                                                                                              │
  Marker ── exact NTA marking (+4/−1, bonus, multi-key, Section B) ── attempts.result                        │
             ▼                                                                                              │
  Coach ── why marks were lost, concept mastery update, 7-day plan ── attempts.coach_report, concept_mastery ─┘
             ▼
  Report card ── NCERT passage per question (Retriever), mistakes, plan
```

| Agent | File | Decides | LLM |
|---|---|---|---|
| Forecaster | `scripts/forecast/*.py`, `src/lib/agents/forecaster.ts` | high-probability concepts / sections for 2027 | no |
| Study Agent | `src/lib/agents/studyAgent.ts`, `src/lib/agent/missions.ts` | each student's daily mission, on its own | no (rules) |
| Test builder | `src/lib/agents/testBuilder.ts` | which questions make up a test | no |
| Marker | `src/lib/agents/marker.ts` | marks | never |
| Coach | `src/lib/agents/coach.ts` | mistake types, mastery, weekly plan | no (rules); explanations later |
| Retriever | `scripts/data/ncert_chunks.py`, `search_ncert()` | the NCERT passage behind a question | no |
| Generator | `src/lib/agents/generator.ts` | new NCERT-grounded drafts (human approves) | yes |

Every autonomous action is logged in `agent_events` (student can read their own), so the agent's behaviour can be
audited. Missions are only made for students whose progress may be tracked (DPDP consent).

Next agentic steps (need API funds): explanation agent (cached, NCERT-grounded), tutor chat with tools
(search NCERT, read the student's mistakes, build a practice set), and a gap-filling loop where the Study Agent asks the
Generator for drafts on high-probability concepts with too few questions (still human-approved).
