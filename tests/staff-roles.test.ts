import { afterEach, describe, expect, it } from "vitest";
import { roleHas, staffRoleCounts, staffRoleFor } from "@/server/staff/staff";

const E = { ...process.env };
afterEach(() => {
  process.env.STAFF_EMAILS = E.STAFF_EMAILS;
  process.env.STAFF_ROLES = E.STAFF_ROLES;
});
const set = (emails: string, roles = "") => {
  process.env.STAFF_EMAILS = emails;
  process.env.STAFF_ROLES = roles;
};

describe("staff roles", () => {
  it("treats a bare STAFF_EMAILS entry as super admin, case-insensitively", () => {
    set("Boss@Co.com");
    expect(staffRoleFor("boss@co.com")).toBe("super_admin");
  });
  it("lets STAFF_ROLES narrow a listed person", () => {
    set("a@co.com", "a@co.com:support");
    expect(staffRoleFor("a@co.com")).toBe("support");
  });
  it("makes a STAFF_ROLES-only person staff", () => {
    set("", "b@co.com:billing");
    expect(staffRoleFor("b@co.com")).toBe("billing");
  });
  it("gives an unknown tier the least privilege, not full access", () => {
    set("", "c@co.com:overlord");
    expect(staffRoleFor("c@co.com")).toBe("support");
  });
  it("denies non-staff", () => {
    set("a@co.com");
    expect(staffRoleFor("stranger@x.com")).toBeNull();
  });
  it("only lets each role change what it owns", () => {
    expect(roleHas("support", "billing.write")).toBe(false);
    expect(roleHas("billing", "content.write")).toBe(false);
    expect(roleHas("content", "orgs.write")).toBe(false);
    expect(roleHas("billing", "billing.write")).toBe(true);
    expect(roleHas("super_admin", "shares.revoke")).toBe(true);
  });
  it("counts people per role without listing them", () => {
    set("a@co.com,b@co.com", "b@co.com:billing,c@co.com:support");
    expect(staffRoleCounts()).toEqual({ super_admin: 1, billing: 1, content: 0, support: 1 });
  });
});
