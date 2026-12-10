# Paper Digest

**English** · [简体中文](README.zh-CN.md)

Paper Digest is a research paper reader for Linux and macOS. Open a local PDF or import a paper using its arXiv ID, abstract URL, or PDF URL. Press `Ctrl+F` on Linux or `Cmd+F` on macOS to search the PDF. Select text to highlight it, take notes, or ask an AI a question. Click a saved passage to jump back to its location in the paper.

## Getting started

Running from source on Linux or macOS requires Node.js 20 or newer, npm, and network access to download npm packages and Electron build tools. Run these commands from the project directory.

```sh
npm install
npm start
```

On Ubuntu systems that restrict user namespaces, the startup script checks for the Chrome or Chromium sandbox helper. If the permissions and API version match, it links the helper into the project's Electron installation. This runs without `sudo`.

On Linux, build a standalone AppImage with the following command.

```sh
npm run dist
```

Open the AppImage in `release/`. If your file manager requires execute permission, enable it in the file properties. On systems without FUSE, launch the AppImage with `--appimage-extract-and-run`. The packaged app can open PDFs and save notes without a development server.

The app starts in dark mode by default. Click the moon or sun icon next to **Settings** to switch the app and PDF display colors. Go to **Settings → Language** to choose English or Simplified Chinese. Both preferences are saved between sessions.

## Paper library

The home screen lists your papers by most recent read by default and shows the date without the time. Click a title to resume reading. Click a star to rate the paper, or click the current rating again to clear it. Use **Edit details** to update the title, authors, and year, add or reuse tags, and write a note about the entire paper.

Search by title, author, tag, or paper note. You can combine filters for year, minimum rating, and tags. Papers must match all selected tags.

When you first open an existing library, the app fills in paper details in the background. It reads embedded PDF metadata and looks up records when it can identify the paper's own arXiv ID. The year comes from the first arXiv submission when available. Use **Unknown year** to find papers with missing dates. If a lookup fails, use **Edit details → Refresh metadata** to retry. Manual edits take precedence over fetched details.

## AI questions

Sign in to Codex CLI or Claude Code from a terminal. Paper Digest looks for the executables on `PATH`, in `~/.local/bin`, and in `/usr/local/bin`. You can also select an executable in **Settings**. Use a Codex version that supports `codex exec --ignore-user-config --ephemeral` or a Claude Code version that supports `claude -p --tools ""`. Requests use the chosen tool's account and service.

Select a passage and click **Ask AI** to open a draft question. When you click **Send question**, the app includes the paper title, the section if available, the passage and page numbers, up to about 1,500 characters of context on each side, and the saved conversation for that passage. The AI is asked to answer in the question's language. You can cancel a request in progress. If it fails, your draft stays available so you can edit it or try another tool.

The app saves notes and drafts as you edit them. Right-click a passage in the sidebar to delete its record, or right-click a conversation turn to delete that question and answer. Both actions ask for confirmation.

## Local data

The default library folder is `library/` inside the app’s Electron user data directory. It contains a PDF copy and a JSON record for each paper. In **Settings → Library location**, you can view, open, or change that folder. Choosing an empty folder copies the current library and keeps the source files. Choosing an existing Paper Digest library switches to that collection. The app restarts after the change.

Copy the entire library folder to back it up. PDFs are deduplicated by content, and you can move the original file after importing it. The file limit is 200 MB. Search and text selection require a PDF text layer. Image-only scans can still be read. The app uses a temporary folder for each CLI request.

## Verification

Run `npm test` to check arXiv ID parsing, persistence, CLI prompts and replies, failure handling, and cancellation. The tests use Node.js built-in modules. For a desktop check, open a two-column PDF and try selecting across lines, revisiting a selection after zooming, restoring your place after closing the app, and sending a question with a signed-in CLI.
