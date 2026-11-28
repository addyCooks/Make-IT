import { describe, expect, it } from "vitest";
import {
  ROLES,
  canChangeRole,
  canRemoveMember,
  can,
  isInviteRole,
  parseRole,
  roleLabel,
  strongest,
  type BoardAction,
  type Role,
} from "./permissions";

/** Who may do what. This table is the same one the database rules and the sync server follow. */
const ALLOWED: Record<BoardAction, Role[]> = {
  view: ["owner", "editor", "viewer"],
  edit: ["owner", "editor"],
  setThumbnail: ["owner", "editor"],
  rename: ["owner"],
  delete: ["owner"],
  invite: ["owner"],
  manageMembers: ["owner"],
  leave: ["editor", "viewer"],
};

describe("can", () => {
  for (const [action, roles] of Object.entries(ALLOWED) as Array<[BoardAction, Role[]]>) {
    it(`${action}: ${roles.join(", ")}`, () => {
      for (const role of ROLES) expect(can(role, action)).toBe(roles.includes(role));
    });
  }

  it("lets somebody who is not on the board do nothing at all", () => {
    for (const action of Object.keys(ALLOWED) as BoardAction[]) {
      expect(can(null, action)).toBe(false);
    }
  });

  it("lets a viewer look but not touch", () => {
    expect(can("viewer", "view")).toBe(true);
    for (const action of [
      "edit",
      "rename",
      "delete",
      "invite",
      "manageMembers",
      "setThumbnail",
    ] as const) {
      expect(can("viewer", action)).toBe(false);
    }
  });
});

describe("canChangeRole", () => {
  it("lets the owner switch an editor or a viewer to editor or viewer", () => {
    for (const from of ["editor", "viewer"] as const) {
      for (const to of ["editor", "viewer"] as const) {
        expect(canChangeRole("owner", from, to)).toBe(true);
      }
    }
  });

  it("never makes anybody an owner, and never changes the owner", () => {
    expect(canChangeRole("owner", "editor", "owner")).toBe(false);
    expect(canChangeRole("owner", "owner", "viewer")).toBe(false);
    expect(canChangeRole("owner", "owner", "owner")).toBe(false);
  });

  it("does not let editors, viewers or strangers change roles", () => {
    for (const actor of ["editor", "viewer", null] as const) {
      expect(canChangeRole(actor, "viewer", "editor")).toBe(false);
      expect(canChangeRole(actor, "editor", "viewer")).toBe(false);
    }
  });
});

describe("canRemoveMember", () => {
  it("lets the owner remove anybody else", () => {
    expect(canRemoveMember("owner", "ada", "grace", "editor")).toBe(true);
    expect(canRemoveMember("owner", "ada", "alan", "viewer")).toBe(true);
  });

  it("does not let the owner remove themselves (they delete the board instead)", () => {
    expect(canRemoveMember("owner", "ada", "ada", "owner")).toBe(false);
  });

  it("lets editors and viewers remove only themselves, which is leaving", () => {
    expect(canRemoveMember("editor", "grace", "grace", "editor")).toBe(true);
    expect(canRemoveMember("viewer", "alan", "alan", "viewer")).toBe(true);
    expect(canRemoveMember("editor", "grace", "alan", "viewer")).toBe(false);
    expect(canRemoveMember("viewer", "alan", "ada", "owner")).toBe(false);
  });

  it("does nothing for somebody who is not on the board", () => {
    expect(canRemoveMember(null, "eve", "alan", "viewer")).toBe(false);
  });
});

describe("roles as data", () => {
  it("parseRole accepts the three roles and nothing else", () => {
    for (const role of ROLES) expect(parseRole(role)).toBe(role);
    for (const bad of ["admin", "OWNER", "", null, undefined, 3, {}])
      expect(parseRole(bad)).toBeNull();
  });

  it("isInviteRole accepts editor and viewer, not owner", () => {
    expect(isInviteRole("editor")).toBe(true);
    expect(isInviteRole("viewer")).toBe(true);
    expect(isInviteRole("owner")).toBe(false);
    expect(isInviteRole("nope")).toBe(false);
  });

  it("strongest picks the role with more rights", () => {
    expect(strongest("viewer", "editor")).toBe("editor");
    expect(strongest("editor", "viewer")).toBe("editor");
    expect(strongest("editor", "owner")).toBe("owner");
    expect(strongest("viewer", "viewer")).toBe("viewer");
    expect(strongest(null, "viewer")).toBe("viewer");
    expect(strongest(null, null)).toBeNull();
  });

  it("has a plain name for each role", () => {
    expect(roleLabel("owner")).toBe("Owner");
    expect(roleLabel("editor")).toBe("Can edit");
    expect(roleLabel("viewer")).toBe("Can view");
  });
});
