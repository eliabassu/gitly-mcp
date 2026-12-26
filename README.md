# Gitly

**A skill and MCP server for Claude that turns any git repo into a 3D city.** It is not an app or a website: you add it to Claude, then type `/gitly` and a repo link in your chat.

<!-- Trailer: drop the video on the empty line below -->



Gitly comes in two parts. Most people only need the first one.

| | Skill | MCP server |
| --- | --- | --- |
| **What it does** | Builds the city, and nothing else. You can fly through it, click it and share it | The city plus a full git client |
| **When the repo changes** | **Nothing happens by itself.** The city is a snapshot: ask Claude to update it | **The city updates by itself,** within seconds |
| **Commit, push, pull, branches** | No, it never changes your repo | Yes, with buttons or by asking Claude |
| **Editing files** | No | Not in Gitly itself. Edit in your editor or let Claude Code do it, and the city shows the change live |
| **Where it works** | Claude chat, Cowork and Claude Code | Claude desktop app, Claude Code and your browser |
| **What you need** | A Claude account | Git on your computer |
| **Get it** | **[Install the skill](#install-it)** | [Install the git client](#install-the-git-client) |

![A project shown as a city: folders are districts, files are buildings, and commits run along a rail with a colour for each branch](docs/images/city.jpg)

*The trailer and the screenshots show a made-up example project called trail-planner. The screenshots are from the full git client.*

- **[Install it](#install-it)**
- [Use it](#use-it)
- [The full git client (MCP)](#the-full-git-client-mcp)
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

## Install it

You need a Claude account and a computer. You don't need to know how to code. It takes about two minutes.

### Step 1: Download Gitly

Click here: **[Download gitly-skill.zip](https://github.com/eliabassu/gitly-mcp/releases/latest/download/gitly-skill.zip)**

The file lands in your Downloads folder. **Leave it as it is. Don't open or unpack it.**

### Step 2: Give it to Claude

1. Open **[claude.ai](https://claude.ai)** in your browser and sign in.
2. Look at the menu on the left. Do you see **Plugins** or **Customize**?

| You see "Plugins" | You see "Customize" |
| --- | --- |
| 1. Click **Plugins** | 1. Click **Customize**, then **Skills** |
| 2. Click **Add** | 2. Click **+**, then **Create skill** |
| 3. Click **Upload plugin** | 3. Click **Upload a skill** |
| 4. Pick `gitly-skill.zip` from your Downloads folder | 4. Pick `gitly-skill.zip` from your Downloads folder |

You should now see **gitly** in the list. If there is a switch next to it, make sure it is on.

### Step 3: Try it

Start a **new chat**, paste this and send it:

```
Show me https://github.com/expressjs/express with Gitly
```

You can also type `/gitly` and the link. Wait a moment. Claude makes a page with a yellow 3D city. **If you see the city, you're done.**

### It doesn't work?

| What happens | What to do |
| --- | --- |
| The download link shows an error page | Get `gitly-skill.zip` from the [releases page](https://github.com/eliabassu/gitly-mcp/releases) |
| You have a folder instead of a ZIP file | Your browser unpacked it. Safari on a Mac does that. Right-click the `gitly` folder, choose Compress, and upload the new ZIP |
| You can't find the upload button | Use a computer, not the phone app. If your account belongs to a company or school, an admin may have turned uploads off |
| Claude says it can't run code | Open Settings, then Capabilities, and turn on **Code execution and file creation**. It can also be called **Create and edit files** |
| Claude says it can't download the repo | In the same place, turn on **Allow network egress**. Or use a ZIP, see [Use it](#use-it) |
| Claude answers, but there is no city | Start a new chat and write "Use the Gitly skill" in your message |

### Only for Claude Code

If you use Claude Code and don't want the steps above, type this into Claude Code:

```
/plugin install gitly --marketplace eliabassu/gitly-mcp
```

If it says it doesn't know `--marketplace`, update Claude Code first. You also need [Git](https://git-scm.com) and [Node.js](https://nodejs.org) 18 or newer on your computer.

## Use it

A *repo* is a project folder with its history, often on GitHub. Tell Claude which one you want to see:

| You have | Do this |
| --- | --- |
| A link | `/gitly https://github.com/owner/repo`, or "Show me https://github.com/owner/repo with Gitly" |
| A ZIP of a project | Add the ZIP to the chat and write "Show this with Gitly" |
| A project open in Claude Code | "Make a Gitly city of this project" |

**In the city**

- Drag to turn it, scroll to zoom.
- Click a building to see which commits changed that file.
- Press **Play** to watch the project grow like a short film. The menus step aside, and the button next to the date sets the speed.
- Pick a theme in the bar at the top, or press **Customize** to change everything.

**Good to know**

- **It does not update by itself.** The city shows the repo as it was when Claude made it. After changes, write "Update the Gitly city" in the same chat. If you added a ZIP, add a new one. For a city that updates by itself, install the [MCP server](#the-full-git-client-mcp).
- **It only shows the repo.** To commit, push or pull from the city, you also need the MCP server.
- **Private until you share it.** The page holds file names and sizes, commit messages, author names and dates. It holds no file contents and no email addresses.
- **Private repos:** use Claude Code on your computer, where Git is already signed in, or add a ZIP to the chat.
- **A ZIP downloaded from GitHub has no history,** so the city then shows only the files.
- **Links that are not from GitHub** may be blocked in chat. Use a ZIP instead.

## The full git client (MCP)

**You can stop reading here.** Everything below is optional and for people who work with Git. The skill only builds a snapshot of the city. If you want the city to update by itself, and to commit, branch, push and pull from it, install the Gitly MCP server. It runs on your own computer and works in the Claude desktop app, in Claude Code and in your browser.

### What you need

- [Git](https://git-scm.com)
- [Node.js](https://nodejs.org) 18 or newer, for Claude Code or for use without Claude
- Windows, macOS or Linux. So far it has only been used on Windows. The automatic tests also pass on macOS and Linux.

There are no npm packages to install.

## Install the git client

Pick one.

### Claude desktop app

1. Get `gitly.mcpb` from the [releases page](https://github.com/eliabassu/gitly-mcp/releases). If it isn't there, [build it yourself](#build-the-extension).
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

**The city updates by itself.** When you or Claude edit, add or delete a file, commit or switch branches in the open repo, you see it within seconds. Commits that other people push show up after a **Fetch**. Repos you opened by link fetch by themselves every minute. For repos on your computer, turn that on in Settings, Updates.

## What you can do

### See and commit your changes

Stage files, write a message and commit. Click a file to see what changed: the camera flies to its building. Only one menu is open at a time, so you can always see the city. Close it with × to get back to the list.

![The changed lines of Path.ts in green and red, next to its folder in the city](docs/images/changes.jpg)

### Look through the history

Search commits and follow the branch graph.

![The History tab with the branch graph, where two branches leave the main line and one is merged again](docs/images/history.jpg)

Open a commit to see its files. The buildings it changed keep their colours while the rest of the city fades. From there you can revert it, cherry-pick it, tag it, check it out or start a branch.

![One commit open with its five changed files and the buttons to branch, tag, check out, revert and cherry-pick](docs/images/commit.jpg)

### Watch it grow

Press **Play** and the city builds itself commit by commit, like a short film. The menus step aside, and the button next to the date sets the speed.

![The replay at commit 9 of 34, with the commit's message at the top and only the first folders built](docs/images/replay.jpg)

### Everything else

- **Branches:** create, switch, merge, rename and delete
- **Remotes:** fetch, pull and push
- **Stashes:** put changes aside and get them back
- **Files:** browse, read, and see who wrote each line
- **Undo:** take back the last commit, or change it

### Make it yours

The bar over the city shows four themes. One click changes everything: buildings, people, trains, panels and colours.

- **Comic:** bold outlines, halftone dots and a sunburst.
- **Treetops:** a village of huts in giant trees.
- **Cyberpunk:** dark towers with neon edges.
- **Office:** white, clean and full of glass.

Next to them you choose the colours: Original, Sunset, Berry, Ocean, Mint, Grape or Cherry. Every theme uses them in its own way. Berry gives Comic a pink sky, Treetops pink leaves, Cyberpunk pink neon and Office a few pink accents.

Press **Customize** (or the C key) to mix your own:

- **Themes:** save your look under a name, copy it as text for a friend, or add one that a friend copied for you. **Surprise me** mixes a new look, and **Undo** brings the last one back.
- **City:** any buildings with any colours, platform size, building height, outlines and background effects.
- **People:** who lives in the city, how many, how big, and which trains they take. With **Code variables** they are named after variables and functions in your files, and a click on one opens its file. That option needs the full git client, because the skill's page holds no file contents.
- **Colours** and **Panels:** every colour, and the style of the panels and buttons.

![The Customize panel with its illustrated themes, next to the Treetops city](docs/images/settings.jpg)

![The Cyberpunk theme: dark towers with neon edges, and people on trains](docs/images/cyberpunk.jpg)

![The Office theme: white buildings with glass bands](docs/images/office.jpg)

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
