"use client";

import { sceneToScreen } from "@/lib/geometry/viewport";
import { useCollabStore } from "@/store/collabStore";
import { useViewportStore } from "@/store/viewportStore";

/** The other people's mouse pointers, with their names, where they are on the board. */
export function RemoteCursors() {
  const peers = useCollabStore((state) => state.peers);
  const viewport = useViewportStore((state) => state.viewport);

  return (
    <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
      {peers.map((peer) => {
        if (!peer.cursor) return null;
        const { x, y } = sceneToScreen(viewport, peer.cursor);
        return (
          <div
            key={peer.clientId}
            data-testid="remote-cursor"
            data-name={peer.name}
            style={{ transform: `translate(${x}px, ${y}px)` }}
            className="absolute top-0 left-0 will-change-transform"
          >
            <svg width="18" height="22" viewBox="0 0 18 22" className="drop-shadow-sm">
              <path
                d="M1 1 L1 17 L5.5 13 L8.5 20 L11 19 L8 12 L14 12 Z"
                fill={peer.color}
                stroke="white"
                strokeWidth="1.2"
                strokeLinejoin="round"
              />
            </svg>
            <span
              style={{ backgroundColor: peer.color }}
              className="absolute top-5 left-4 rounded-md px-1.5 py-0.5 text-xs font-medium whitespace-nowrap text-white shadow-sm"
            >
              {peer.name}
            </span>
          </div>
        );
      })}
    </div>
  );
}
