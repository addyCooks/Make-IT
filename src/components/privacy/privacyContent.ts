/**
 * The words of the privacy page (/privacy), away from the markup so a test can check them (privacyContent.test.ts).
 * Every statement here describes what the code does today; when the code changes, change the words and the date.
 */

export const PRIVACY_PATH = "/privacy";

export interface PrivacySection {
  /** The anchor in the page address (/privacy#interview). */
  id: string;
  title: string;
  paragraphs?: string[];
  /** A short list shown after the paragraphs. */
  items?: string[];
}

export const PRIVACY = {
  /** The day the words last changed, once for people and once for programs; a test keeps them equal. */
  updated: "4 December 2026",
  updatedIso: "2026-12-04",
  lead: "Make IT is a whiteboard for developers. This page says, in plain words, what it keeps about you, who else sees it, and how to get rid of it.",
  short: [
    "You can draw without an account. Then your board stays in your browser and nobody else gets it.",
    "If you sign in, Make IT keeps your name, email address and picture from GitHub or Google, plus the boards and interviews you choose to save.",
    "The AI interviewer sends the topic, your board as words and your chat to Groq. It does not send your name or email.",
    "Make IT has no ads, no analytics and no tracking, and it will never sell your information.",
    "You can delete your boards and interviews yourself, and ask for your whole account to be deleted.",
  ],
  contact: {
    label: "Open an issue on GitHub",
    href: "https://github.com/addyCooks/Make-IT/issues",
  },
  sections: [
    {
      id: "who",
      title: "Who runs Make IT",
      paragraphs: [
        "Make IT is a free, independent project, not a company's product. Its source code is public at github.com/addyCooks/Make-IT, so anyone can check what it does.",
        "When this page says “we”, it means the person who runs Make IT. The page covers the website, its live-sharing server and the AI connector.",
      ],
    },
    {
      id: "drawing",
      title: "If you only draw",
      paragraphs: [
        "You do not need an account to draw. With no account, your board is saved in your browser, on your own device. It is not sent to us, and we cannot see it.",
        "Something leaves your browser only when you choose it: pressing Share puts the board in a live room (see “Saved boards and sharing”), and asking the AI interviewer sends the text described under “The AI interviewer”.",
      ],
    },
    {
      id: "account",
      title: "If you sign in",
      paragraphs: [
        "You can sign in with GitHub or Google. GitHub or Google does the signing in, together with Supabase, the service that runs Make IT's accounts. We never see your password.",
        "From the one you pick we receive your name, your email address and your profile picture. The name and picture go into a profile, so the boards you save and share show who you are. Your email address is kept by Supabase's sign-in service and is used only to recognise your account.",
        "With Google, Make IT asks only for that basic profile. It does not ask to read your Gmail, Google Drive, contacts, calendar or anything else in your Google account.",
        "Make IT's use and transfer of information received from Google APIs follows the Google API Services User Data Policy, including its Limited Use requirements. Google information is used only to sign you in and to show your name and picture. It is never sold, never used for ads, and given to nobody except the services that run Make IT (listed below).",
      ],
    },
    {
      id: "boards",
      title: "Saved boards and sharing",
      paragraphs: [
        "When you are signed in you can save boards. A saved board is kept in Supabase's database: its name, its drawing, a small picture of it for your “My boards” page, and who may open it with their role (owner, editor or viewer). The drawing is read and written only by Make IT's sync server, and only for people who have a role on that board.",
        "An invite link is kept only as a fingerprint, never as the link itself. It stops working after 7 days (or the number the owner chose) or when the owner switches it off.",
        "People who are on a board at the same time see each other's name and cursor, so the name you show there is your profile name, or the name you pick for a shared room.",
        "Pressing Share without an account makes a live room. It is held in the memory of the sync server (on Render) only while people are in it, and it is forgotten about 30 minutes after the last person leaves. Nothing about it is saved in a database.",
      ],
    },
    {
      id: "interview",
      title: "The AI interviewer",
      paragraphs: [
        "When you press Ask interviewer or End interview, Make IT's server sends a request to Groq, the company whose AI model plays the interviewer. The request holds the topic, the time left, your board written out as words (the names of shapes, the words on arrows, text and sticky notes), and your replies in the chat. It holds not your name or email, and not a picture of the board.",
        "Groq handles that request under its own privacy policy. Do not write passwords, secrets or other people's private details on a board you send to the interviewer.",
        "If you are signed in, a finished interview is saved to your account: the topic, the chat, the scores, the board as words, and a copy of the board so you can open it again. Only you can read your saved interviews.",
        "To keep one visitor from asking the AI too often, the server counts requests by account, or by internet address when there is no account. The count lives in memory only and is not saved.",
      ],
    },
    {
      id: "connector",
      title: "The AI connector",
      paragraphs: [
        "If you add Make IT as a connector in Claude or another AI agent, you sign in with your Make IT account and press Allow on a page that says what the agent may do. The agent can then list, create, read and change your saved boards, as far as your roles allow. What the agent reads from a board goes to the company that runs the agent, under that company's policy.",
        "The connector's login can never delete or rename a board, invite people, change who has a role, or touch your profile or saved interviews: the database itself refuses these. Make IT writes one short log line for each call, with the tool, whether it worked, how long it took, the first 8 characters of your account id and the app's name, never what was asked or answered.",
      ],
    },
    {
      id: "services",
      title: "Who else handles information",
      paragraphs: [
        "Make IT uses these services, and each handles your information only to run Make IT, under its own privacy policy:",
      ],
      items: [
        "Supabase: the database and the sign-in service (accounts, profiles, saved boards and interviews).",
        "Vercel: hosts the website. Like any web host, it sees the usual details of a request, such as your internet address, and keeps ordinary server logs.",
        "Render: runs the sync server for live sharing and for saving shared boards.",
        "Groq: answers the AI interviewer's requests.",
        "GitHub and Google: sign you in, if you choose them.",
        "Make IT has no ads, never sells your information and does not share it for marketing. It uses no analytics or tracking tools.",
      ],
    },
    {
      id: "browser",
      title: "What stays in your browser",
      paragraphs: [
        "Make IT does not use tracking or advertising cookies. It keeps these things in your browser's own storage, on your device:",
      ],
      items: [
        "your personal board and its backup, so it is there when you come back, and an offline copy of a shared room",
        "your branches, and an interview that is still running, so a reload does not lose it",
        "the name and colour others see on your cursor, and your light or dark theme",
        "your sign-in, if you are signed in, so you stay signed in until you sign out",
        "You can clear all of this in your browser's settings. Signing out removes your sign-in from the browser.",
      ],
    },
    {
      id: "delete",
      title: "Deleting your information",
      items: [
        "Boards: the owner can delete a board in My boards. That removes its drawing, its picture, its members and its invite links.",
        "Interviews: open My past interviews, open one, and delete it.",
        "Your account: ask for it to be deleted (see Contact). Deleting an account removes its profile, the boards it owns and its saved interviews with it.",
        "Sign-in access: you can take Make IT's access away at github.com/settings/applications or myaccount.google.com/permissions. That does not delete what Make IT has saved.",
        "Your browser's copy: clear the site's data in your browser's settings.",
      ],
    },
    {
      id: "children",
      title: "Children",
      paragraphs: [
        "Make IT is not meant for children under 13 and does not knowingly collect information from them. If you think a child has made an account, tell us (see Contact) and it will be removed.",
      ],
    },
    {
      id: "changes",
      title: "When this page changes",
      paragraphs: [
        "If this page changes in a way that matters, the date at the top changes too. Older versions stay in the project's history on GitHub.",
      ],
    },
    {
      id: "contact",
      title: "Contact",
      paragraphs: [
        "For a question about your information, or a request to delete your account, open an issue on the project's GitHub page. An issue is public, so do not put anything private in it: say that you need to talk in private and ask for a way to do that.",
      ],
    },
  ] satisfies PrivacySection[],
};
