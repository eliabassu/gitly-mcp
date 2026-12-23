# Gitly guide

## First steps

1. **Install Git** from https://git-scm.com if you don't have it.
2. **Install Gitly** (see the README), then restart Claude.
3. **Run the setup.** Say "Set up Gitly" in any Claude app, or use the command below in Claude Code. It checks what is ready and what is left to do.
4. **Open a repo.** Say "Open C:\Projects\my-repo in Gitly" or "Open https://github.com/owner/repo in Gitly".

## Commands

Saying it works in every Claude app. In Claude Code you can also type `/gitly` and pick the command from the list, or type it in full.

| Say | In the `/` list | Typed in full | What it does |
| --- | --- | --- | --- |
| "Set up Gitly" | `gitly:setup (MCP)` | `/mcp__gitly__setup` | Checks Git, your name and email, and the repo |
| "How does Gitly work?" | `gitly:docs (MCP)` | `/mcp__gitly__docs` | Shows this guide |
| "Turn on Gitly auto-update" | `gitly:auto-update (MCP)` | `/mcp__gitly__auto-update on` | Also `off`, `check` and `now` |

Typing only `/gitly:setup` does not run it. The names use the name the server was added under, here `gitly`.

## Reading the city

- A district is a folder and a building is a file. Taller means a bigger file, or more commits if you choose that in Settings.
- The ring rail holds the commits. Each branch has its own colour.
- A marker over a building means the file has changes that are not committed.
- Drag to turn, scroll to zoom, shift-drag to move. Click anything for details.
- Space plays the history, the arrow keys step through commits, P hides the panel, C opens Customize and Escape resets the view.

## Everyday work

- **Commit:** in Changes, stage the files, write a message and press Commit.
- **Get and send commits:** Fetch, Pull and Push are at the top of the panel.
- **Branches:** switch, create, merge, rename and delete them in Branches.
- **Go back:** open a commit in History to revert it, check it out or start a branch there.
- **Ask Claude:** "What changed today?", "Commit this", "Show me the file that changed most". Claude works on the repo that is open, and the answer names the repo it changed.
- **Things that cannot be undone:** before Claude discards changes, aborts a merge, deletes a stash or force-deletes a branch, Gitly asks you, or makes Claude ask you.

## Updates

Auto-update is off until you turn it on. When it is on, Gitly asks GitHub for a new release once a day at most.

- **Installed from a git clone:** a new release is installed by itself and used after the next restart of Claude. If the folder has changes of its own or is not on `main`, it is left alone. This runs code from the Gitly repo on your computer, so only turn it on if you trust that repo.
- **Installed from `gitly.mcpb`:** Gitly tells you when there is a new version. Download it and install it over the old one.

This only updates Gitly. To fetch your own repos automatically, use Settings, Updates in the Gitly view.

## When something does not work

- **"Git was not found":** install Git and restart Claude.
- **Commit fails and asks who you are:** set your name and email. "Set up Gitly" shows how.
- **Push, pull or a repo link fails:** Gitly uses the login Git already has. Run `git fetch` in that repo in a terminal once and sign in there.
- **"No repo is open yet":** say which one to open.
- **The link in the browser says Forbidden or asks for a fresh link:** open the repo again. The link changes with every start.
- **The commands are missing:** restart Claude, then type `/gitly`. If they are still missing, say "Set up Gitly" instead.
