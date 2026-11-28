import type { SupabaseClient } from "@supabase/supabase-js";
import { DEFAULT_INVITE_DAYS, createInviteToken, hashInviteToken, isInviteToken } from "./invites";
import { isInviteRole, parseRole, type InviteRole, type Role } from "./permissions";

export type BoardsErrorCode =
  | "not_signed_in"
  | "not_found"
  | "not_allowed"
  | "invalid_name"
  | "invalid_role"
  | "invalid_invite"
  | "failed";

/** A problem with a board action, in a form the screens can show. */
export class BoardsError extends Error {
  constructor(
    readonly code: BoardsErrorCode,
    message: string,
  ) {
    super(message);
    this.name = "BoardsError";
  }
}

export interface BoardSummary {
  id: string;
  ownerId: string;
  name: string;
  /** A small picture as a data address, or null before the first one was made. */
  thumbnail: string | null;
  createdAt: string;
  /** When the drawing was last changed. */
  updatedAt: string;
  /** What I may do on it. */
  role: Role;
}

export interface Member {
  userId: string;
  role: Role;
  name: string;
  avatarUrl: string | null;
  joinedAt: string;
}

export interface Invite {
  id: string;
  role: InviteRole;
  createdAt: string;
  expiresAt: string;
  maxUses: number | null;
  uses: number;
  revoked: boolean;
}

export const MAX_BOARD_NAME = 100;
export const DEFAULT_BOARD_NAME = "Untitled board";

/** A board name as it will be saved (spaces squeezed), or null when it is empty or too long. */
export function cleanBoardName(value: string): string | null {
  if (typeof value !== "string") return null;
  const name = value.replace(/\s+/g, " ").trim();
  return name === "" || name.length > MAX_BOARD_NAME ? null : name;
}

/** A sentence for the screens. */
export function friendlyMessage(error: unknown): string {
  if (error instanceof BoardsError) {
    switch (error.code) {
      case "not_signed_in":
        return "Please sign in first.";
      case "not_found":
        return "That board could not be found, or you are not on it.";
      case "not_allowed":
        return "You are not allowed to do that.";
      case "invalid_name":
        return `Give the board a name of 1 to ${MAX_BOARD_NAME} letters.`;
      case "invalid_role":
        return "That role can not be given.";
      case "invalid_invite":
        return error.message || "This invite link does not work.";
      default:
        return "Something went wrong. Please try again.";
    }
  }
  return "Something went wrong. Please try again.";
}

function fromDatabase(error: { message: string; code?: string }): BoardsError {
  switch (error.code) {
    case "42501":
      return new BoardsError("not_allowed", error.message);
    case "PGRST116":
      return new BoardsError("not_found", error.message);
    case "28000":
      return new BoardsError("not_signed_in", error.message);
    case "P0001":
      return new BoardsError("invalid_invite", error.message);
    default:
      return new BoardsError("failed", error.message);
  }
}

const BOARD_COLUMNS = "id, owner_id, name, thumbnail, created_at, updated_at";
const INVITE_COLUMNS = "id, role, created_at, expires_at, max_uses, uses, revoked";

type Row = Record<string, unknown>;

function toBoard(row: Row, role: Role): BoardSummary {
  return {
    id: String(row.id),
    ownerId: String(row.owner_id),
    name: String(row.name),
    thumbnail: typeof row.thumbnail === "string" ? row.thumbnail : null,
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at),
    role,
  };
}

function toInvite(row: Row): Invite {
  return {
    id: String(row.id),
    role: isInviteRole(row.role) ? row.role : "viewer",
    createdAt: String(row.created_at),
    expiresAt: String(row.expires_at),
    maxUses: typeof row.max_uses === "number" ? row.max_uses : null,
    uses: typeof row.uses === "number" ? row.uses : 0,
    revoked: row.revoked === true,
  };
}

/**
 * Everything the screens do with boards, on top of Supabase. Every call goes through the database's
 * row level security, so a refusal comes from the database and not from this code: when it changed
 * nothing, the answer is "not allowed". `getUserId` says who is signed in (or null).
 */
export function createBoardsApi(client: SupabaseClient, getUserId: () => string | null) {
  const me = (): string => {
    const id = getUserId();
    if (!id) throw new BoardsError("not_signed_in", "Not signed in");
    return id;
  };

  /** The rows of a result, or the error as a BoardsError. */
  const rows = (result: {
    data: unknown;
    error: { message: string; code?: string } | null;
  }): Row[] => {
    if (result.error) throw fromDatabase(result.error);
    return Array.isArray(result.data) ? (result.data as Row[]) : [];
  };
  const one = (result: {
    data: unknown;
    error: { message: string; code?: string } | null;
  }): Row | null => {
    if (result.error) throw fromDatabase(result.error);
    return result.data && typeof result.data === "object" ? (result.data as Row) : null;
  };
  /** An update or delete that changed nothing was refused by the database rules (or aimed at nothing). */
  const changedSomething = (result: {
    data: unknown;
    error: { message: string; code?: string } | null;
  }) => {
    if (rows(result).length === 0) throw new BoardsError("not_allowed", "Nothing was changed");
  };

  return {
    async listBoards(): Promise<BoardSummary[]> {
      const userId = me();
      const boards = rows(
        await client.from("boards").select(BOARD_COLUMNS).order("updated_at", { ascending: false }),
      );
      const mine = rows(
        await client.from("board_members").select("board_id, role").eq("user_id", userId),
      );
      const roles = new Map(mine.map((row) => [String(row.board_id), parseRole(row.role)]));
      return boards.flatMap((row) => {
        const role = roles.get(String(row.id));
        return role ? [toBoard(row, role)] : [];
      });
    },

    async createBoard(name: string = DEFAULT_BOARD_NAME): Promise<BoardSummary> {
      const clean = cleanBoardName(name);
      if (clean === null) throw new BoardsError("invalid_name", "Invalid name");
      const userId = me();
      const row = one(
        await client
          .from("boards")
          .insert({ owner_id: userId, name: clean })
          .select(BOARD_COLUMNS)
          .single(),
      );
      if (!row) throw new BoardsError("failed", "The board was not created");
      return toBoard(row, "owner");
    },

    async renameBoard(id: string, name: string): Promise<void> {
      const clean = cleanBoardName(name);
      if (clean === null) throw new BoardsError("invalid_name", "Invalid name");
      me();
      changedSomething(
        await client.from("boards").update({ name: clean }).eq("id", id).select("id"),
      );
    },

    async deleteBoard(id: string): Promise<void> {
      me();
      changedSomething(await client.from("boards").delete().eq("id", id).select("id"));
    },

    /** The board and my role on it, or null when there is no such board for me. */
    async getBoard(id: string): Promise<{ board: BoardSummary; role: Role } | null> {
      const userId = me();
      const row = one(await client.from("boards").select(BOARD_COLUMNS).eq("id", id).maybeSingle());
      if (!row) return null;
      const membership = one(
        await client
          .from("board_members")
          .select("role")
          .eq("board_id", id)
          .eq("user_id", userId)
          .maybeSingle(),
      );
      const role = parseRole(membership?.role);
      return role ? { board: toBoard(row, role), role } : null;
    },

    async listMembers(boardId: string): Promise<Member[]> {
      me();
      const result = rows(
        await client
          .from("board_members")
          .select("user_id, role, created_at, profiles(display_name, avatar_url)")
          .eq("board_id", boardId)
          .order("created_at", { ascending: true }),
      );
      return result.flatMap((row) => {
        const role = parseRole(row.role);
        if (!role) return [];
        const embedded = Array.isArray(row.profiles) ? row.profiles[0] : row.profiles;
        const profile = (embedded ?? {}) as Row;
        return [
          {
            userId: String(row.user_id),
            role,
            name:
              typeof profile.display_name === "string" && profile.display_name !== ""
                ? profile.display_name
                : "Someone",
            avatarUrl: typeof profile.avatar_url === "string" ? profile.avatar_url : null,
            joinedAt: String(row.created_at),
          },
        ];
      });
    },

    async setMemberRole(boardId: string, userId: string, role: InviteRole): Promise<void> {
      if (!isInviteRole(role)) throw new BoardsError("invalid_role", "Invalid role");
      me();
      changedSomething(
        await client
          .from("board_members")
          .update({ role })
          .eq("board_id", boardId)
          .eq("user_id", userId)
          .select("user_id"),
      );
    },

    async removeMember(boardId: string, userId: string): Promise<void> {
      me();
      changedSomething(
        await client
          .from("board_members")
          .delete()
          .eq("board_id", boardId)
          .eq("user_id", userId)
          .select("user_id"),
      );
    },

    /** Leaves a board (removes yourself). The owner can not leave. */
    async leaveBoard(boardId: string): Promise<void> {
      return this.removeMember(boardId, me());
    },

    async listInvites(boardId: string): Promise<Invite[]> {
      me();
      return rows(
        await client
          .from("board_invites")
          .select(INVITE_COLUMNS)
          .eq("board_id", boardId)
          .order("created_at", { ascending: false }),
      ).map(toInvite);
    },

    /**
     * Makes an invite link for a board. The secret is made here and only a fingerprint of it is sent
     * to the database, so the secret is only ever known to this page, which shows it once.
     */
    async createInvite(
      boardId: string,
      role: InviteRole,
      options: { days?: number; maxUses?: number | null } = {},
    ): Promise<{ token: string; invite: Invite }> {
      if (!isInviteRole(role)) throw new BoardsError("invalid_role", "Invalid role");
      me();
      const days = Math.min(90, Math.max(1, options.days ?? DEFAULT_INVITE_DAYS));
      const maxUses =
        options.maxUses && Number.isInteger(options.maxUses) && options.maxUses > 0
          ? options.maxUses
          : null;
      const token = createInviteToken();
      const row = one(
        await client
          .from("board_invites")
          .insert({
            board_id: boardId,
            role,
            token_hash: await hashInviteToken(token),
            expires_at: new Date(Date.now() + days * 86_400_000).toISOString(),
            max_uses: maxUses,
          })
          .select(INVITE_COLUMNS)
          .single(),
      );
      if (!row) throw new BoardsError("failed", "The invite was not created");
      return { token, invite: toInvite(row) };
    },

    async revokeInvite(inviteId: string): Promise<void> {
      me();
      changedSomething(
        await client
          .from("board_invites")
          .update({ revoked: true })
          .eq("id", inviteId)
          .select("id"),
      );
    },

    /** Joins a board with the secret from an invite link. */
    async acceptInvite(token: string): Promise<{ boardId: string; role: Role }> {
      if (!isInviteToken(token))
        throw new BoardsError("invalid_invite", "This invite link does not work.");
      me();
      const result = rows(await client.rpc("accept_invite", { p_token: token }));
      const joined = result[0];
      const role = parseRole(joined?.role);
      if (!joined || !role)
        throw new BoardsError("invalid_invite", "This invite link does not work.");
      return { boardId: String(joined.board_id), role };
    },

    /** Sets the picture the dashboard shows (owners and editors). */
    async setThumbnail(boardId: string, dataUrl: string): Promise<void> {
      me();
      const result = await client.rpc("set_board_thumbnail", {
        p_board: boardId,
        p_thumbnail: dataUrl,
      });
      if (result.error) throw fromDatabase(result.error);
    },
  };
}

export type BoardsApi = ReturnType<typeof createBoardsApi>;
