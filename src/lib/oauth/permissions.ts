// What the connector's "Allow" page promises. docs/connector.md and the database rules enforce the same list: an app can read
// and draw on a person's boards, and can never delete a board, invite people or change who can see a board.

/** What an app that was allowed can do. */
export const CAN_DO = [
  "see the list of your boards",
  "read the boards you ask it about",
  "create new boards",
  "change boards where you are an owner or an editor",
] as const;

/** What it can never do, whatever it asks. */
export const CANNOT_DO = ["delete boards", "invite people", "change who can see a board"] as const;
