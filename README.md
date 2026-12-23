# Gitly

**Give Claude any git repo and get it back as a 3D city.** Gitly is a skill: you paste a repo link, Claude makes an artifact you can fly through, click and share. It works in Claude chat, Cowork and Claude Code.

![A project shown as a city: folders are districts, files are buildings, and commits run along a rail with a colour for each branch](docs/images/city.jpg)

*The screenshots show a made-up example project called trail-planner.*

- [Install the skill](#install-the-skill)
- [Use it](#use-it)
- [The full git client](#the-full-git-client)
- [Install the git client](#install-the-git-client)
- [First steps](#first-steps)
- [What you see](#what-you-see)
- [What you can do](#what-you-can-do)
- [Commands](#commands)
- [Which git providers work](#which-git-providers-work)
- [How much Claude usage it takes](#how-much-claude-usage-it-takes)
- [Safety and privacy](#safety-and-privacy)
- [Updates](#updates)
- [Problems](#problems)
- [For developers](#for-developers)

## Install the skill

**Claude chat and Cowork**

1. Download [gitly-skill.zip](https://github.com/eliabassu/gitly-mcp/releases/latest/download/gitly-skill.zip). Don't unpack it.
2. In Claude, open Customize, Skills, press +, then Create skill, Upload a skill, and pick the file.

That's all. A skill you upload belongs to your Claude account, so Cowork gets it too, and so does Claude Code if you are signed in with the same account. Uploading skills needs "Code execution and file creation" to be on, under Settings, Capabilities.

**Claude Code only**

```
/plugin install gitly --marketplace eliabassu/gitly-mcp
```

## Use it

Say what you want to see:

- "Show me https://github.com/expressjs/express with Gitly"
- "Make a Gitly city of this project"
- Or upload a repo as a ZIP and say "Gitly this"

You get an artifact with the city, the history, all branches and all files. Click a building to see which commits changed it, or press Play to watch the repo grow.

- **It is a snapshot.** Ask Claude to update it when the repo has changed.
- **What is in it:** file names and sizes, commit messages, author names and dates. No file contents and no email addresses. The artifact is private until you share it.
- **Private repos** work in Claude Code on your computer, where Git is already signed in. In chat, upload the repo as a ZIP.
- **A ZIP from GitHub has no history,** so the page then shows only the files.
- **In chat, links to github.com work by default.** For other hosts, allow them in Claude's settings for code execution, or upload a ZIP.

## The full git client

Everything below is optional. If you also want to commit, branch, push and see live changes, install the Gitly server. It runs on your own computer and works in the Claude desktop app, in Claude Code and in your browser.

### What you need

- [Git](https://git-scm.com)
- [Node.js](https://nodejs.org) 18 or newer, for Claude Code or for use without Claude
- Windows, macOS or Linux. So far it has only been tested on Windows.

There are no npm packages to install.

## Install the git client

Pick one.

### Claude desktop app

1. Get `gitly.mcpb` from the [releases page](https://github.com/eliabassu/gitly-mcp/releases). If there is no release yet, [build it yourself](#build-the-extension).
2. In Claude, open Settings, Extensions and install the file.
3. Restart Claude.

### Claude Code

Paste this one line into PowerShell or a terminal. It is the same on Windows, macOS and Linux:

```
git clone https://github.com/eliabassu/gitly-mcp.git "$HOME/.gitly/app"; claude mcp add --scope user gitly node "$HOME/.gitly/app/server/index.mjs"
```

Then restart Claude Code. This downloads Gitly to `.gitly/app` in your home folder and makes it available in all your projects.

To update it by hand, run `git -C "$HOME/.gitly/app" pull`, or turn on [auto-update](#updates).

### Without Claude

```
git clone https://github.com/eliabassu/gitly-mcp.git
node gitly-mcp/server/index.mjs --web /path/to/your/repo
```

Your browser opens with the city. Gitly runs until you close the terminal window.

## First steps

1. Tell Claude **"Set up Gitly"**. It checks Git, your name and email, and the repo, and helps with what is missing.
2. Say **"Open C:\Projects\my-repo in Gitly"**, or use a link: "Open https://github.com/owner/repo in Gitly".
3. Click a building to read a file, or a ball on the rail to see a commit.

## What you see

| In the city | In your repo |
| --- | --- |
| District | Folder |
| Building | File. Taller means a bigger file, or more commits if you choose that in Settings |
| Round tower | Image, font, sound or video |
| House | Document, such as Markdown or PDF |
| Ball on the rail | Commit |
| Colour of the rail | Branch |
| Marker over a building | A change you have not committed: green is new, orange is changed, red is deleted or in conflict |

**Moving around:** drag to turn, scroll to zoom, shift-drag to move. Space plays the history, the arrow keys step through commits, P hides the panel and Escape resets the view.

The city updates within seconds when something changes in the repo.

## What you can do

### See and commit your changes

Stage files, write a message and commit. Click a file to see what changed, and its building lights up in the city.

![The Changes tab with three changed files, next to the changed lines of routes.ts](docs/images/changes.jpg)

### Look through the history

Search commits, follow the branch graph and open a commit to see its files. From there you can revert it, cherry-pick it, tag it, check it out or start a branch.

![The History tab with the branch graph, and one commit open with its two changed files](docs/images/history.jpg)

### Everything else

- **Branches:** create, switch, merge, rename and delete
- **Remotes:** fetch, pull and push
- **Stashes:** put changes aside and get them back
- **Files:** browse, read, and see who wrote each line
- **Undo:** take back the last commit, or change it

### Make it yours

There are five themes, and you can change every colour, the building height and how much is shown.

![The Settings panel with the five themes and all colours](docs/images/settings.jpg)

![The same city in the dark Midnight theme, with the Branches tab open](docs/images/midnight.jpg)

### Ask Claude

You can also just say what you want:

- "What changed in this repo this week?"
- "Commit this with a good message."
- "Show me the file that changed most."
- "Create a branch for the login fix."

Claude works on the repo that is open and tells you which one it changed.

**What it can't do:** force push, start or continue a rebase, edit files or conflicts, or show pull requests and issues.

## Commands

Saying it works in every Claude app. In Claude Code you can also type `/gitly` and pick the command from the list, or type it in full.

| Say | Or type | What it does |
| --- | --- | --- |
| "Set up Gitly" | `/mcp__gitly__setup` | Checks what is ready and what is left to do |
| "How does Gitly work?" | `/mcp__gitly__docs` | Shows the [guide](docs/GUIDE.md) |
| "Turn on Gitly auto-update" | `/mcp__gitly__auto-update on` | Also `off`, `check` and `now` |

## Which git providers work

**A folder on your computer:** any provider. Gitly uses your own Git, so if `git pull` and `git push` work there, they work in Gitly.

**Opening a link:**

| Link | Works |
| --- | --- |
| GitHub, GitLab and Bitbucket, also links to a file or branch page | Yes |
| Other `https://` hosts, such as Codeberg or Gitea | Yes, with the main link of the repo |
| `git@host:owner/repo.git` | Yes |
| Azure DevOps web links, `ssh://` and `http://` | No. Clone the repo with Git and open the folder |

For a private repo, sign in with Git once first, for example by running `git fetch` in a terminal.

## How much Claude usage it takes

Not much. These are estimates for a small repo:

| What | Tokens, about |
| --- | --- |
| Having Gitly installed | 1,200 per session |
| Opening a repo, or a commit | 50 to 250 |
| Reading the status | 500 |
| Reading a big file | Up to 11,500 per portion |

The view in the browser talks to Gitly directly, so clicking around there uses no tokens. Read files and diffs in the view, and ask Claude when you want something explained or done.

## Safety and privacy

- **It runs on your computer.** There is no Gitly server and no tracking.
- **What goes online:** Git talks to your own remotes, the page loads its fonts from Google Fonts, and auto-update asks GitHub if you turn it on. What Claude reads through Gitly becomes part of your chat, like anything else you share with Claude.
- **Your login stays with Git.** Gitly never sees or stores it.
- **Nothing is lost without a yes.** Discarding changes, aborting a merge, deleting a stash and force-deleting a branch need your confirmation. Claude apps that can't show Gitly's question rely on Claude to ask you.
- **The browser page** can only be reached from your computer, and only with the secret in its link. Don't share that link while Gitly is running.
- **Git is called safely:** never through a shell, and reading files never leaves the repo.

Gitly keeps its data in `.gitly` in your home folder: settings, recent repos, in `repos` the ones you opened by link, and in `app` Gitly itself if you installed it for Claude Code.

**To remove Gitly,** uninstall the extension or run `claude mcp remove --scope user gitly`. You can then delete the `.gitly` folder, but first push any work you did in repos you opened by link, because they are stored there.

## Updates

Auto-update is off until you turn it on. It then looks for a new release once a day at most.

- **Git clone:** installs new releases by itself, and uses them after the next restart of Claude. It leaves the folder alone if you changed something in it or are not on `main`.
- **Extension:** tells you about a new version, and you install the new `gitly.mcpb` over the old one.

Updates run new code from this repo on your computer, so only turn them on if you trust it.

## Problems

| Problem | What to do |
| --- | --- |
| "Git was not found" | Install Git and restart Claude |
| Git doesn't know who you are when you commit | Say "Set up Gitly". It shows the two commands to run |
| Push, pull or a link fails | Run `git fetch` in that repo in a terminal and sign in there |
| "No repo is open yet" | Tell Claude which repo to open |
| The browser asks for a fresh link | Open the repo again. The link changes with every start |
| The commands are missing | Restart Claude, or say "Set up Gitly" instead |

## For developers

| File | Job |
| --- | --- |
| `server/index.mjs` | MCP server over stdio, 5 tools |
| `server/help.mjs` | Setup, guide, updates and the commands |
| `server/git.mjs` | Runs git, parses the output |
| `server/api.mjs` | One small API for all views, settings, recent repos |
| `server/web.mjs` | Local web page |
| `app/city.js` | The 3D city (three.js) |
| `app/app.js` | The git client |

| Tool | Job |
| --- | --- |
| `gitly_open` | Opens a folder or a link |
| `gitly_show` | Moves the camera to a file or commit |
| `gitly_read` | Reads status, history, diffs, files and blame |
| `gitly_write` | Runs git actions |
| `gitly_help` | Setup, guide and updates |

Optional environment variables:

| Name | Job |
| --- | --- |
| `GITLY_REPO` | Repo to show first when none is named |
| `GITLY_HOME` | Folder for settings instead of `.gitly` |
| `GITLY_PORT` | Port of the web page. The default is 4923, or a free one if that is taken |
| `GITLY_NO_BROWSER` | Set it to `1` so `--web` only prints the link |

### Test

`npm test` uses throwaway repos in the temp folder, never yours.

### Build the extension

```
npx @anthropic-ai/mcpb pack . gitly.mcpb
```

### Release

Auto-update looks for tags like `v1.2.3`. Set the same version in `package.json` and `manifest.json`, commit to `main`, push the tag, and attach `gitly.mcpb` to a GitHub release of that tag.

## Credits

[three.js](https://threejs.org) is included under the MIT licence.

## Licence

[MIT](LICENSE). Use it, change it and share it as you like, as long as the licence text stays with it.
