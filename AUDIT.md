# CodeLens audit, December 2026

What was wrong, and what changed on the `revamp` branch.

## Broken

| Problem | Now |
| --- | --- |
| Every question failed. Groq retired the model the code asked for | Uses a current model, with a second one as fallback |
| Clicking a file never opened its panel | Opens details, and the address remembers the file, view and line |
| GitHub errors went to the console and left a blank screen | Says what went wrong and offers another repository |
| Refreshing while loading opened an example repository instead | Each repository has its own address, such as `/pallets/flask` |
| `owner/repo`, links without `https://` and `/tree/…` links were refused | All accepted |
| Searching the file tree hid matches inside closed folders | Search covers every file |
| Fixed widths made it unusable on a phone | Works at 375 px, with a bottom bar for the panes |
| An error in one view emptied the whole page | Shows a message and a way back |

## Untrue or fake

| Problem | Now |
| --- | --- |
| The loading screen was a set of timers | Shows the files actually read, and rooms fill in as they arrive |
| The "dependency graph" was only the folder tree | Reads the imports in the code and links real files |
| Made-up file details could appear for real repositories | Removed. Details come from the file |
| The chat saw file names and the README, but no code | Picks the relevant code, and cites the lines |
| "Architecture" and "Files" were the same view | Replaced by Plan, Links and Code |
| Sign In, Get Started, Manifesto, Attach, Commands and the footer links did nothing | Removed |
| A pretend signed-in user on a "Free plan" | Removed |

## Security

| Problem | Now |
| --- | --- |
| Groq keys were in `VITE_` variables, which copies them into the public browser files. An old local build contained them | Keys stay on the server. **Replace the keys if any old build was deployed** |
| Anyone could use the keys without limits | Same site only, 12 questions per visitor every 5 minutes |

## Still open

- **Public repositories only.** Private ones need a GitHub sign-in.
- **GitHub's limit.** Without a sign-in, about 30 repositories an hour per network.
- **Large repositories.** The first 400 source files are read, then more on request.
- **Links are read from the text.** Anything decided while the program runs, such as plugins or dynamic imports, is missed. Some Rust module paths are not matched: 48 in ripgrep.
- **The question limit is approximate.** It is kept in memory, so each server instance counts separately.
- **Groq's own limit** is shared by all visitors, about 8,000 tokens a minute per key.
- **Not tested on Vercel.** The chat function was tested through the local server.
