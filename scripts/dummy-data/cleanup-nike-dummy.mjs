// Removes everything seed-nike-dummy.mjs inserted, using its manifest, and
// restores the settings it changed. Run from the project root:
//   node <this file> <manifest path>
import { readFileSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";

const manifestPath = process.argv[2];
if (!manifestPath) throw new Error("usage: node cleanup-nike-dummy.mjs <manifest path>");
const manifest = JSON.parse(readFileSync(manifestPath, "utf8"));

const env = Object.fromEntries(
  readFileSync(".env.local", "utf8")
    .split(/\r?\n/)
    .filter((l) => l && !l.startsWith("#") && l.includes("="))
    .map((l) => {
      const i = l.indexOf("=");
      return [l.slice(0, i).trim(), l.slice(i + 1).trim().replace(/^["']|["']$/g, "")];
    }),
);
const sb = createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });
const { projectId, inserted, original } = manifest;

async function deleteIds(table, ids, column = "id") {
  let removed = 0;
  for (let i = 0; i < ids.length; i += 100) {
    const { error, count } = await sb.from(table).delete({ count: "exact" }).in(column, ids.slice(i, i + 100));
    if (error) throw new Error(`${table}: ${error.message}`);
    removed += count ?? 0;
  }
  console.log(`${table}: removed ${removed}`);
}

// check_results cascade from checks; prompt children cascade from prompts.
await deleteIds("checks", inserted.checks);
await deleteIds("prompt_fanout_queries", inserted.fanout);
await deleteIds("opportunity_analyses", inserted.opportunities);
await deleteIds("improvement_plans", inserted.improvementPlans);
await deleteIds("project_domain_aliases", inserted.domainAliases);
await deleteIds("prompts", inserted.prompts);
await deleteIds("competitors", inserted.competitors);

if (inserted.projectEngines.length) {
  const { error } = await sb.from("project_engines").delete().eq("project_id", projectId).in("engine_id", inserted.projectEngines);
  if (error) throw new Error(`project_engines: ${error.message}`);
  console.log(`project_engines: removed ${inserted.projectEngines.join(", ")}`);
}

if (manifest.changedCheckFrequency) {
  const { error } = await sb.from("projects").update({ check_frequency_hours: original.checkFrequencyHours ?? null }).eq("id", projectId);
  if (error) throw new Error(`projects: ${error.message}`);
  console.log(`check_frequency_hours restored to ${original.checkFrequencyHours ?? "null"}`);
}

console.log("cleanup complete");
