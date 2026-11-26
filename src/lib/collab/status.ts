/** What the person sees about the connection to the other people. */
export type ConnectionStatus = "connected" | "connecting" | "reconnecting" | "offline";

export interface ConnectionFacts {
  /** What the browser says about the network (navigator.onLine). */
  online: boolean;
  /** The state of the WebSocket to the sync server. */
  socket: "connected" | "connecting" | "disconnected";
  /** Has it been connected at least once since the board was opened? */
  everConnected: boolean;
}

/**
 * Offline: there is no network, so changes are kept on this computer and sent later. Connected: the
 * server can be reached. Otherwise it is trying: "connecting" the first time, "reconnecting" after
 * a connection that was lost.
 */
export function connectionStatus({
  online,
  socket,
  everConnected,
}: ConnectionFacts): ConnectionStatus {
  if (!online) return "offline";
  if (socket === "connected") return "connected";
  return everConnected ? "reconnecting" : "connecting";
}
