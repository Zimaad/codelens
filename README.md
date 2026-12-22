# CodeLens

See how a codebase fits together. Open a public GitHub repository and CodeLens draws every file as a room on a floor plan, traces the imports between them, and answers questions with links to the lines.

- **Plan.** Room size follows file size, and colour shows how many files use it. Point at a room to trace its imports. Select a folder's wall to go inside.
- **Links.** What a file uses and what uses it, one step at a time.
- **Code.** Read any file, with its imports as links.
- **Ask.** Answers come from the code itself, and each citation opens the line.

It reads imports in JavaScript, TypeScript, Python, Go, Rust, Java, Kotlin, C# and Swift, among others. See `src/lib/languages.js`.

## Run it

You need Node 22 or newer.

```bash
npm install
npm run dev
```

The plan, links and code work without any keys. Questions need a [Groq](https://console.groq.com) key in `.env`:

```env
GROQ_API_KEY=your_key
```

Add `GROQ_API_KEY2`, `GROQ_API_KEY3` and so on to share the load between keys. Never start the name with `VITE_`: that prefix is how keys end up in the browser.

| Command | Does |
| --- | --- |
| `npm run dev` | Development server, including `/api/chat` |
| `npm test` | Tests for the import reader and the chat endpoint |
| `npm run build` | Production build into `dist` |
| `node scripts/inspect.mjs owner/repo` | Prints what the import reader finds in a repository |

## Deploy

Built for Vercel: `api/chat.js` is the chat function and `vercel.json` sends page addresses to the app. Set `GROQ_API_KEY` in the project's environment variables.

## How it is laid out

| Folder | Holds |
| --- | --- |
| `src/lib` | GitHub loading, import reading, the link graph, plan layout, picking code for a question |
| `src/pages`, `src/components` | The interface |
| `server/chat.js` | Asks Groq, moves to the next key or model on failure, limits each visitor |

[AUDIT.md](AUDIT.md) lists what was wrong with the first version and what is still open.

## License

MIT
