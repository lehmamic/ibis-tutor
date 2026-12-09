// setup.ts – Claude Code and Python on this computer, and Claude's answers the window shows.

// ---------- Claude Code on this computer (src/main/tools.ts) ----------
export type ClaudeTool =
  | { state: "checking" }
  | { state: "missing"; problem?: string }                                    // not installed (or it does not start)
  | { state: "loggedOut"; version?: string }
  | { state: "ready"; version?: string; account?: string; loginUnknown?: boolean }; // loginUnknown: an old Claude Code that cannot tell

// Python for the scripts of the skills (solve-math-rigorously checks its maths with sympy). Optional: without it Ibis works,
// the skills just do the maths without their scripts.
export type PythonTool =
  | { state: "checking" }
  | { state: "unsupported" }                            // Windows: the sandbox for the scripts does not work there
  | { state: "missing"; xcode: boolean }                // no Python 3.9 or newer. xcode: macOS can install Apple's command line tools (they bring Python)
  | { state: "noPackages"; version: string; update?: boolean } // Python is there, the packages of the skills not (update: an older set is there)
  | { state: "ready"; version: string; claudeTooOld?: boolean }; // claudeTooOld: Claude Code must be updated before Ibis uses the scripts

// Installing, logging in or setting up Python, started from the window.
export type ToolsJob = {
  kind: "install" | "login" | "python";
  running: boolean;
  ok?: boolean;          // when it is over
  error?: string;
  output: string;        // what the program wrote (the end of it)
  url?: string;          // login: the page to log in on
  codeWanted?: boolean;  // login: Claude Code asks for the code from that page
};

export type ToolsView = {
  claude: ClaudeTool;
  python: PythonTool;
  job: ToolsJob | null;
  installCommand: string; // to type in the terminal yourself
  terminal: boolean;      // the app can open the Terminal with the command (macOS)
};

export type ClaudeAnswer = { ok: true; text: string } | { ok: false; error: string };

export type AvatarAnswer = { ok: true; svg: string } | { ok: false; error: string };
