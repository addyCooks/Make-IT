import type { PastelName } from "@/lib/style/palette";

/** The words of the AI connector section of the landing page (see docs/connector.md). A test keeps the tool list true. */

export interface ConnectorStep {
  title: string;
  text: string;
}

export interface ConnectorTool {
  /** The tool's real name, as an AI agent sees it (a test checks it against the connector's own list). */
  name: string;
  /** What it means, in words for a person. */
  label: string;
}

export const CONNECTOR = {
  /** The anchor the top bar jumps to. */
  id: "connector",
  tag: "AI connector",
  tagColor: "orange" as PastelName,
  title: "Let Claude draw on your boards",
  lead: "Add one web address to Claude or a coding agent, sign in with your Make IT account and say Allow. There is nothing to install. Then just ask: it describes nodes and arrows, and the layout is automatic.",
  /** Where the website serves the connector, after its own address. */
  path: "/mcp",
  steps: [
    {
      title: "Add the address",
      text: "In Claude: Customize, Connectors, add a custom connector, and paste it. In Claude Code, add it as a remote MCP server named make-it.",
    },
    {
      title: "Sign in and say Allow",
      text: "Sign in with your account. You are told what the app can do before you press Allow, and you can say no.",
    },
    {
      title: "Ask for a drawing",
      text: "“Make a board called Shop with a web app, an API and a database.” The board appears in your account, and shows live for anybody who has it open.",
    },
  ] satisfies ConnectorStep[],
  toolsTitle: "Ten tools, all about your saved boards",
  tools: [
    { name: "list_boards", label: "List your boards" },
    { name: "create_board", label: "Create a board" },
    { name: "describe_board", label: "Describe a board" },
    { name: "add_nodes", label: "Add boxes" },
    { name: "add_edges", label: "Add arrows" },
    { name: "update_node", label: "Change a box" },
    { name: "remove_node", label: "Remove a box" },
    { name: "export_svg", label: "Get a picture (SVG)" },
    { name: "board_to_code", label: "Diagram to code" },
    { name: "compare_boards", label: "Compare two boards" },
  ] satisfies ConnectorTool[],
  limits:
    "It can see your boards, make new ones and change boards where you are an owner or an editor. It can never delete boards, invite people or touch your practice interviews: the database itself refuses, whatever the app asks.",
  local:
    "No account? A local server does the same for .makeit files in a folder on your own computer, with no network.",
};
