import { BoardsError, cleanBoardName, friendlyMessage, type BoardSummary } from "@/lib/boards/api";
import type { SceneElement } from "@/lib/elements/types";
import { ToolError } from "../errors";
import { closestName } from "../graph/checks";
import { editBoardElements, readBoardElements, type RoomAccess } from "./room";

// The saved boards of one signed-in person, as the hosted tools see them: find a board by name or id, read it, change
// it, make a new one. The list and the making of boards go through the database (so its row level security decides who
// sees what), and the drawing goes through the sync server (so its roles decide who may change it).

/** The part of the boards service the store needs (createBoardsApi of the website has it). */
export interface BoardsApiLike {
  listBoards(): Promise<BoardSummary[]>;
  createBoard(name: string): Promise<BoardSummary>;
}

/** The part of the sync server client the store needs (room.ts has it). */
export interface RoomsLike {
  read: (access: RoomAccess) => Promise<SceneElement[]>;
  edit: typeof editBoardElements;
}

export interface HostedConfig {
  syncUrl: string;
  /** The website's address as the sync server expects it in the origin of a connection. */
  siteOrigin: string;
  /** The website's address, for links to a board. */
  siteUrl: string;
  timeoutMs?: number;
}

export interface HostedBoards {
  list(): Promise<BoardSummary[]>;
  /** A board by its id, or by its name (capital letters and extra spaces do not matter). */
  find(reference: string): Promise<BoardSummary>;
  read(reference: string): Promise<{ board: BoardSummary; elements: SceneElement[] }>;
  /** Changes a board the person may change. See editBoardElements. */
  edit<R>(
    reference: string,
    compute: (
      previous: SceneElement[],
      board: BoardSummary,
    ) => { elements: readonly SceneElement[]; result: R },
  ): Promise<{ board: BoardSummary; result: R }>;
  create(name: string, elements: readonly SceneElement[]): Promise<BoardSummary>;
  /** The address of the board on the website. */
  link(board: BoardSummary): string;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const MAX_NAMES_SHOWN = 20;
const flat = (text: string) => text.replace(/\s+/g, " ").trim().toLowerCase();

/** A failure of the boards service as a message the agent can read. */
async function plainly<T>(work: Promise<T>): Promise<T> {
  try {
    return await work;
  } catch (error) {
    if (error instanceof BoardsError) throw new ToolError(friendlyMessage(error));
    throw error;
  }
}

export function createHostedBoards(options: {
  config: HostedConfig;
  /** The person's login. It is the only thing that gives access: the database and the sync server check it. */
  token: string;
  api: BoardsApiLike;
  rooms?: RoomsLike;
}): HostedBoards {
  const { config, token, api } = options;
  const rooms = options.rooms ?? { read: readBoardElements, edit: editBoardElements };
  const access = (board: BoardSummary): RoomAccess => ({
    syncUrl: config.syncUrl,
    siteOrigin: config.siteOrigin,
    boardId: board.id,
    token,
    ...(config.timeoutMs === undefined ? {} : { timeoutMs: config.timeoutMs }),
  });

  const store: HostedBoards = {
    list: () => plainly(api.listBoards()),

    async find(reference) {
      const boards = await store.list();
      const ref = reference.trim();
      if (UUID.test(ref)) {
        const byId = boards.find((board) => board.id === ref.toLowerCase());
        if (byId) return byId;
      }
      const same = boards.filter((board) => flat(board.name) === flat(ref));
      if (same.length === 1) return same[0];
      if (same.length > 1) {
        throw new ToolError(
          `Several boards are called '${ref}' (ids: ${same.map((board) => board.id).join(", ")}). Use the id.`,
        );
      }
      if (boards.length === 0) {
        throw new ToolError(
          `No board called '${ref}'. You have no boards yet; create one with create_board.`,
        );
      }
      const names = boards.map((board) => board.name);
      const guess = closestName(ref, names);
      const shown = names.slice(0, MAX_NAMES_SHOWN).join(", ");
      const more =
        names.length > MAX_NAMES_SHOWN ? ` and ${names.length - MAX_NAMES_SHOWN} more` : "";
      throw new ToolError(
        `No board called '${ref}'.${guess ? ` Did you mean '${guess}'?` : ""} Your boards: ${shown}${more}.`,
      );
    },

    async read(reference) {
      const board = await store.find(reference);
      return { board, elements: await rooms.read(access(board)) };
    },

    async edit(reference, compute) {
      const board = await store.find(reference);
      if (board.role === "viewer") {
        throw new ToolError(
          `'${board.name}' is view-only for you (your role is viewer). Ask its owner for edit access.`,
        );
      }
      return {
        board,
        result: await rooms.edit(access(board), (previous) => compute(previous, board)),
      };
    },

    async create(name, elements) {
      const clean = cleanBoardName(name);
      if (clean === null) {
        throw new ToolError("A board name must be 1 to 100 characters and not empty.");
      }
      const existing = (await store.list()).find((board) => flat(board.name) === flat(clean));
      if (existing) {
        throw new ToolError(
          `You already have a board called '${existing.name}' (id ${existing.id}). Choose another name, or use add_nodes to change that one.`,
        );
      }
      const board = await plainly(api.createBoard(clean));
      try {
        await rooms.edit(access(board), () => ({ elements, result: null }));
      } catch (error) {
        const reason = error instanceof Error ? error.message : String(error);
        throw new ToolError(
          `The board '${board.name}' was created, but drawing on it failed: ${reason} Open it on the website (${store.link(board)}) or try add_nodes.`,
        );
      }
      return board;
    },

    link: (board) => `${config.siteUrl.replace(/\/+$/, "")}/boards/${board.id}`,
  };
  return store;
}
