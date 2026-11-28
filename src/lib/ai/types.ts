/** One message in the format AI chat services take. */
export interface ChatMessage {
  role: "system" | "user" | "assistant";
  content: string;
}

/** One thing said in the interview chat: by the AI interviewer or by the person practising. */
export interface ChatTurn {
  role: "interviewer" | "candidate";
  text: string;
}

/** Everything the interviewer needs to know to ask the next question or to score. */
export interface InterviewContext {
  /** What is being designed: "Design WhatsApp". */
  topic: string;
  /** How long the interview is, in minutes. */
  totalMinutes: number;
  /** How much of it is left (0 when time is up). */
  minutesLeft: number;
  /** The board as text (see describeDiagram). */
  diagramText: string;
  /** The conversation so far, oldest first. */
  chat: readonly ChatTurn[];
}
