# agent-terminal-statuslines

Copy a status line for Claude Code as one JavaScript file, and connect your own data. Each design here is called a look. Every look except Geddan works in Claude Code. Moonlit, Timeblock and Geddan have drawing code that you call from your own Pi extension.

Pick a look from the pictures, which show sample data. Click a picture to open the folder with its code and README. Then set it up [with your agent](#set-up-a-look-with-your-agent) or [by hand](#set-up-a-look-by-hand).

## Looks

### Panels

[![Panels](looks/panels/preview.png)](looks/panels)

### Cockpit

[![Cockpit](looks/cockpit/preview.png)](looks/cockpit)

### Ribbon

[![Ribbon](looks/ribbon/preview.png)](looks/ribbon)

### Rail

[![Rail](looks/rail/preview.png)](looks/rail)

### Editorial

[![Editorial](looks/editorial/preview.png)](looks/editorial)

### Frame

[![Frame](looks/frame/preview.png)](looks/frame)

### Context and week

[![Context and week](looks/context-week/preview.png)](looks/context-week)

### Plain

[![Plain](looks/plain/preview.png)](looks/plain)

### Minion God

[![Minion God](looks/minion-god/preview.gif)](looks/minion-god)

### Starry panels

[![Starry panels](looks/starry-panels/preview.gif)](looks/starry-panels)

### Moonlit

[![Moonlit](looks/moonlit/preview.gif)](looks/moonlit)

### Timeblock

[![Timeblock](looks/timeblock/preview.gif)](looks/timeblock)

### Geddan

[![Geddan](looks/geddan/preview.gif)](looks/geddan)

## Rows and widths

| Look | Rows | Terminal width |
|---|---|---|
| [Panels](looks/panels) | 12 at 84 columns | follows the terminal |
| [Cockpit](looks/cockpit) | 3 | at least 84 columns |
| [Ribbon](looks/ribbon) | 3 | at least 84 columns |
| [Rail](looks/rail) | 3 | at least 84 columns |
| [Editorial](looks/editorial) | 3 | at least 84 columns |
| [Frame](looks/frame) | 8 at 84 columns | follows the terminal |
| [Context and week](looks/context-week) | 11 at 84 columns | follows the terminal |
| [Plain](looks/plain) | 8 at 84 columns | follows the terminal |
| [Minion God](looks/minion-god) | 2, animated | at least 103 columns |
| [Starry panels](looks/starry-panels) | 10 at 84 columns, animated | follows the terminal |
| [Moonlit](looks/moonlit) | 2, animated | at least 65 columns |
| [Timeblock](looks/timeblock) | 2, animated | at least 65 columns |
| [Geddan](looks/geddan) | 4, for Pi | at least 34 columns |

The rows and widths are for the sample data, except that Minion God needs 103 columns only when the context is nearly full. A look can have fewer rows when you leave values out, and Claude Code cuts a long folder path in Moonlit and Timeblock.

Panels, Context and week, and Frame need a [Nerd Font](https://www.nerdfonts.com) for their icons.

## Where the data comes from

Claude Code sends the folder, the session name, the model and its effort, the context, the cache share, and the 5-hour and weekly limits, when it has them. A look works out some values from those, such as the pace of a limit. Values from elsewhere, such as tasks or a branch, are samples. The README of each look lists its samples.

A Claude Code look needs no packages. As published, it reads the JSON that Claude Code sends on standard input and prints colored text. It opens no files, runs no commands and makes no network requests.

## Set up a look with your agent

Give your coding agent this prompt. The link is for Ribbon. For another Claude Code look, replace `ribbon` with the name of its folder, such as `panels`.

```text
Read this status line and its README:
https://github.com/testy-cool/agent-terminal-statuslines/tree/main/looks/ribbon
If I already have a status line or a ~/.claude/statusline.mjs, ask me before changing it.
Save statusline.mjs as ~/.claude/statusline.mjs and keep its layout.
Connect the values in CUSTOM to my data. If I have no data for a value, set it to null unless the README says to keep it.
Then turn it on in ~/.claude/settings.json, with the settings from the README.
```

## Set up a look by hand

You need Claude Code and Node. The looks are tested on Node 22 and 24. The commands are for macOS and Linux, and they install Ribbon. For another Claude Code look, replace `ribbon` in the first link with the name of its folder. For Pi, follow the README of the look.

1. Download the file. If you already have a `~/.claude/statusline.mjs`, save a copy first, because the download replaces it.

   ```bash
   curl --fail --silent --show-error --location --create-dirs --output ~/.claude/statusline.mjs https://raw.githubusercontent.com/testy-cool/agent-terminal-statuslines/main/looks/ribbon/statusline.mjs
   ```

2. Draw the look once with the sample data:

   ```bash
   sample=$(curl --fail --silent --show-error --location https://raw.githubusercontent.com/testy-cool/agent-terminal-statuslines/main/sample-session.json) &&
     echo "$sample" | COLUMNS=84 STATUSLINE_NOW=1796040000000 node ~/.claude/statusline.mjs
   ```

   You should see these three rows:

   ![Ribbon, a status line of three rows](looks/ribbon/preview.png)

3. Open `~/.claude/statusline.mjs`. The values in `CUSTOM` are samples and do not update. Set them to `null` to hide them, except `reserve`, which must stay a number in the looks that have it. To show live data such as your branch, replace the value with code that reads it, or ask your agent to write that code.

4. Add this setting inside the outer braces of `~/.claude/settings.json`, with a comma between it and any other setting. If you already have `statusLine`, replace it.

   ```json
   "statusLine": { "type": "command", "command": "node ~/.claude/statusline.mjs" }
   ```

   If the file does not exist, create it and put `{ }` around the setting. An animated look also needs `refreshInterval`:

   ```json
   "statusLine": { "type": "command", "command": "node ~/.claude/statusline.mjs", "refreshInterval": 1 }
   ```

5. Start Claude Code and send a message. The status line should appear.

To turn it off, run `/statusline remove it` in Claude Code, or delete `statusLine` from the settings.

## Requirements and limits

- Claude Code shows a status line only in a folder that you have trusted.
- Claude Code sends the 5-hour and weekly limits only to claude.ai subscribers, after the first reply in a session.
- Looks that follow the terminal width need Claude Code 2.1.153 or later and at least 38 columns. The animated looks need 2.1.97 or later.
