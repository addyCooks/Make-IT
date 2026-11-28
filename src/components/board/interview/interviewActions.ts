import { useCodeStore } from "@/store/codeStore";
import { useInterviewStore } from "@/store/interviewStore";

/** Shows the interview panel on the right. The code panel is on the right too, so it makes room. */
export function showInterviewPanel(): void {
  useCodeStore.getState().setOpen(false);
  useInterviewStore.getState().setPanelOpen(true);
}
