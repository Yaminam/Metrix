import { afterEach, describe, expect, it } from "vitest";
import { SUPABASE_PROJECT_REF, supabaseConfig } from "@/lib/supabase/project";

const jwt = (ref: string) => `eyJ${Buffer.from("{}").toString("base64url")}.${Buffer.from(JSON.stringify({ ref })).toString("base64url")}.sig`;
const OLD = process.env.NEXT_PUBLIC_SUPABASE_URL;
afterEach(() => {
  process.env.NEXT_PUBLIC_SUPABASE_URL = OLD;
});

describe("supabase project guard", () => {
  it("allows only the configured project", () => {
    process.env.NEXT_PUBLIC_SUPABASE_URL = `https://${SUPABASE_PROJECT_REF}.supabase.co`;
    expect(() => supabaseConfig(jwt(SUPABASE_PROJECT_REF))).not.toThrow();
  });
  it("refuses another project's URL", () => {
    process.env.NEXT_PUBLIC_SUPABASE_URL = "https://someotherprojectref.supabase.co";
    expect(() => supabaseConfig(jwt(SUPABASE_PROJECT_REF))).toThrow(/Refusing/);
  });
  it("refuses another project's key even on the right URL", () => {
    process.env.NEXT_PUBLIC_SUPABASE_URL = `https://${SUPABASE_PROJECT_REF}.supabase.co`;
    expect(() => supabaseConfig(jwt("someotherprojectref"))).toThrow(/Refusing/);
  });
  it("refuses a missing key", () => {
    process.env.NEXT_PUBLIC_SUPABASE_URL = `https://${SUPABASE_PROJECT_REF}.supabase.co`;
    expect(() => supabaseConfig("")).toThrow();
  });
});
