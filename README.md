# Gitly

Your git repo as a 3D neural city in comic style, with a full git client around it. It runs on your own computer as an MCP server.

- Folders are floating districts, files are buildings, commits run on a ring rail and light up what they changed.
- Changes, history with a branch graph, branches, tags, stashes, files, diffs and blame.
- Stage, commit, amend, undo, branch, merge, revert, cherry-pick, stash, fetch, pull and push.
- Updates by itself when the repo changes.
- Five themes, and every colour can be changed.

Needs [Git](https://git-scm.com). No npm packages to install.

## Install

**Claude desktop app:** install `gitly.mcpb` under Settings, Extensions.

**Claude Code:** `claude mcp add gitly -- node /path/to/gitly/server/index.mjs` (Node 18 or newer)

**Without Claude:** `node server/index.mjs --web /path/to/repo`

Then ask Claude: "Open C:\Projects\my-repo in Gitly" or "Open https://github.com/owner/repo in Gitly".

## How it works

| File | Job |
| --- | --- |
| `server/index.mjs` | MCP server over stdio, 4 tools |
| `server/git.mjs` | Runs git, parses the output |
| `server/api.mjs` | One small API for all views, settings, recent repos |
| `server/web.mjs` | Local web page |
| `app/city.js` | The 3D city (three.js) |
| `app/app.js` | The git client |

The same page runs in three places: inside a Claude chat (MCP Apps), as a Claude artifact, and in the browser.

## Safety

- Git gets its arguments as a list, never through a shell. Branch names cannot be options and file access stays inside the repo.
- The web page only listens on 127.0.0.1 and needs the secret in its link.
- Your Git login is used by Git itself. Gitly never sees or stores it.
- There is no force push. Discarding, deleting and undoing ask first.
- Settings are in `~/.gitly/config.json`. Repos opened by link are cloned to `~/.gitly/repos`.

## Test

`npm test` uses throwaway repos in the temp folder.

three.js is included under the MIT licence.
