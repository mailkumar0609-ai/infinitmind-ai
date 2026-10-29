# InfiniteMind AI

An agentic study app for NEET UG aspirants: forecasts high-probability topics from past papers,
builds practice tests, marks them exactly like NTA (+4 / −1), and gives NCERT-linked feedback.
MVP: Biology (Botany + Zoology), English + Hindi.

## Project map
| Path | What it is |
| --- | --- |
| `src/config/neetPattern.ts` | Exam pattern as config (questions, marks, duration) |
| `src/lib/agents/` | Agents: `marker` (done), `forecaster`, `generator`, `testBuilder`, `coach` (stubs) |
| `src/lib/llm.ts` | The only place that calls an LLM (swap provider here) |
| `src/lib/supabase.ts` | Database clients |
| `supabase/migrations/` | Database schema (run in order) |
| `scripts/data/` | Python data tools (JSONL → SQL import) |
| `data/raw/` | Your original PDFs (not committed) |
| `data/processed/` | Extracted questions, diagrams (not committed) |
| `docs/` | PLAN, SESSIONS (build checklist), LOG (what was done), DATA_FORMAT |
| `CLAUDE.md` | Rules Claude Code follows in this repo |

## First-time setup
You need **Node.js 20+**, **Git** and **Python 3.11+**.

```bash
# 1. Install
npm install

# 2. Check everything works
npm test            # marking engine tests
npm run build       # production build

# 3. Run the app
npm run dev         # open http://localhost:3000
```

### Connect Supabase
1. Create a project at supabase.com, region **Mumbai (ap-south-1)**.
2. Dashboard → **SQL Editor** → paste `supabase/migrations/0001_init.sql` → **Run**.
3. Copy `.env.example` to `.env.local` and fill in the URL, anon key and service-role key
   (Project settings → API). Never commit `.env.local`.

### Python tools
```bash
python -m venv .venv
source .venv/bin/activate          # Windows: .venv\Scripts\activate
pip install -r scripts/requirements.txt
python scripts/data/test_questions_to_sql.py
```

### Import questions into the database
```bash
python scripts/data/questions_to_sql.py data/processed/biology_questions.jsonl --out supabase/seed/questions.sql
```
Then paste `supabase/seed/questions.sql` into the Supabase SQL Editor and Run. Re-running is safe.

## Put it on GitHub
```bash
git remote add origin https://github.com/<you>/infinitemind-ai.git
git push -u origin main
```
Keep the repository **private**.

## Working with Claude Code
Open this folder in Claude Code. It reads `CLAUDE.md` automatically. Start each session with the
prompt from the chat, and finish by checking that tests pass and `docs/LOG.md` is updated.
