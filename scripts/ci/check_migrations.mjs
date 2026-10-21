// Guard for "never edit a migration that has already been run" (CLAUDE.md). supabase/migrations.lock.json records
// a hash of every applied migration. This check fails when a locked file changed or disappeared, or when the
// numbering has a gap or a duplicate. New files are fine; after applying one to the database, add it with --add.
// Line endings are ignored (Windows checkouts).
//
// usage:  node scripts/ci/check_migrations.mjs          (CI)
//         node scripts/ci/check_migrations.mjs --add    (lock newly applied migrations; never changes old entries)
import { readFileSync, readdirSync, writeFileSync, existsSync } from "node:fs";
import { createHash } from "node:crypto";

const DIR = "supabase/migrations";
const LOCK = "supabase/migrations.lock.json";
const hash = (f) => createHash("sha256").update(readFileSync(`${DIR}/${f}`, "utf8").replace(/\r\n/g, "\n")).digest("hex");

const files = readdirSync(DIR).filter((f) => f.endsWith(".sql")).sort();
const lock = existsSync(LOCK) ? JSON.parse(readFileSync(LOCK, "utf8")) : {};
const problems = [];

const nums = files.map((f) => Number(f.slice(0, 4)));
nums.forEach((n, i) => {
  if (!/^\d{4}_[a-z0-9_]+\.sql$/.test(files[i])) problems.push(`${files[i]}: name must look like 0019_short_name.sql`);
  if (n !== i + 1) problems.push(`${files[i]}: expected number ${String(i + 1).padStart(4, "0")} (gap or duplicate)`);
});
for (const [f, h] of Object.entries(lock)) {
  if (!files.includes(f)) problems.push(`${f}: applied migration was deleted or renamed`);
  else if (hash(f) !== h) problems.push(`${f}: applied migration was EDITED — undo the change and write a new migration instead`);
}
const fresh = files.filter((f) => !(f in lock));
if (process.argv.includes("--add") && problems.length === 0) {
  for (const f of fresh) lock[f] = hash(f);
  writeFileSync(LOCK, JSON.stringify(lock, null, 1) + "\n");
  console.log(`Locked: ${fresh.join(", ") || "nothing new"}`);
} else if (fresh.length) {
  console.log(`Not yet locked (fine until applied): ${fresh.join(", ")}`);
}
if (problems.length) {
  console.error(problems.map((p) => `✗ ${p}`).join("\n"));
  process.exit(1);
}
console.log(`✓ ${Object.keys(lock).length} applied migrations unchanged, numbering 0001–${String(files.length).padStart(4, "0")} complete`);
