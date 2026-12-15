# ADR-021: Web sources only in their own job, and a find is material

## Status

Accepted

## Context

The skill `teach` asks to find trustworthy sources first and never to teach from own knowledge. In Ibis, content comes only through material, Claude and the parents' approval (`AGENTS.md` "Content"). A topic without material stays a gap, and Ibis can explain nothing about it.

Until now no Claude call had internet access. The maths sandbox shuts it out on purpose (`infrastructure/claude/mathShell.ts`), because text from uploaded material must not reach the internet or the parents' files.

A web page is text written by strangers. It can hold instructions for Claude (prompt injection), advertising, wrong content or content unfit for a child. A conversation with the child has the Ibis tools and reads the child's data, so a page must never reach it as instructions.

## Decision

We will let Ibis search the web for sources only in a background job of its own (job kind `source-search`), and we will treat every find as material that needs the parents' approval.

- Ibis asks for a search with the talk tool `request_source_search` (subject, topic, gap). A practice has no such tool, and no conversation has a web tool.
- The search call is the only Claude call with internet. It gets exactly `WebSearch`, `WebFetch` and `Skill`; no `Read`, no `Bash`, no file tool, no MCP server, and an empty temporary working folder instead of the child's folder. `commonArgs` refuses web tools together with file or shell tools.
- The prompt holds only subject, topic, grade, textbook, the gap and addresses to avoid; nothing about the child.
- The app cleans the answer in the domain (`cleanFinds`): at most three finds, `https` addresses only, short own-words fields, at most two short quotes. No copy of a page is stored.
- Each find becomes a job of kind `source` with a material entry of source `web`, status «wartet». The parents open the page and say yes or no, and decide whether the child may open it (default no).
- Before the approval the child sees neither address nor content of a find, and Ibis sees only title and status.
- An approved find is a source like other material; later prompts read only its stored summary, as data. A rejected address is kept per child and never suggested again.
- The parents can turn the search off (`sourceSearch` in `settings.json`, default on). In the adults mode the app approves a find like other material.

## Consequences

- Extends the rule "content only through material, Claude and approval" in `AGENTS.md`: a find is material from the web, and the approval stays.
- The maths sandbox stays without network. A search call never gets the maths shell.
- A new data format (job kinds, the `find` field, `rejected` in `sources.json`) comes with migration v12, which only raises the version.
- The quality of finds for Swiss textbooks depends on the skill `ibis:source-search`; its evals and a live check tune it.
- Lessons (LM 18) can build on approved web sources.
