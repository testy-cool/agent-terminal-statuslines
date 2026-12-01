# agent-terminal-statuslines

Copy a status line for Claude Code as one JavaScript file, and connect your own data. Moonlit, Timeblock and Geddan have drawing code that you call from your own Pi extension.

[![Ribbon, a status line of three rows](looks/ribbon/preview.png)](looks/ribbon)

The picture shows Ribbon with sample data. Claude Code sends the folder, the session name, the model and its effort, the context, and the 5-hour and weekly limits, when it has them. The branch, the project, the tasks, the other models, the "fab" limit and the compaction settings are sample values that you replace or leave out.

Each design, called a look here, has a folder with a picture, the code and a README. A Claude Code look needs no packages. As published, it reads the JSON that Claude Code sends on standard input and prints colored text. It opens no files, runs no commands and makes no network requests.

## Set up a look with your agent

Give your coding agent this prompt. The link is for Ribbon. For another Claude Code look, use the link to its folder from [Looks](#looks).

```text
Read this status line and its README:
https://github.com/testy-cool/agent-terminal-statuslines/tree/main/looks/ribbon
If I already have a status line or a ~/.claude/statusline.mjs, ask me before changing it.
Save statusline.mjs as ~/.claude/statusline.mjs and keep its layout.
Connect the values in CUSTOM to my data. If I have no data for a value, set it to null unless the README says to keep it.
Then turn it on in ~/.claude/settings.json, with the settings from the README.
```

## Set up a look by hand

You need Claude Code and Node. The looks are tested on Node 22 and 24. The commands are for macOS and Linux, and they install Ribbon. For another Claude Code look, replace `ribbon` in the first link. For Pi, follow the README of the look.

1. Download the file. If you already have a `~/.claude/statusline.mjs`, save a copy first, because the download replaces it.

   ```bash
   curl --fail --silent --show-error --location --create-dirs --output ~/.claude/statusline.mjs https://raw.githubusercontent.com/testy-cool/agent-terminal-statuslines/main/looks/ribbon/statusline.mjs
   ```

2. Draw the look once with the sample data:

   ```bash
   sample=$(curl --fail --silent --show-error --location https://raw.githubusercontent.com/testy-cool/agent-terminal-statuslines/main/sample-session.json) &&
     echo "$sample" | COLUMNS=84 STATUSLINE_NOW=1796040000000 node ~/.claude/statusline.mjs
   ```

   You should see the three rows in the picture above.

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
- The rows and widths in the table are for the sample data, except that Minion God needs 103 columns only when the context is nearly full. A look can have fewer rows when you leave values out, and Claude Code cuts a long folder path in Moonlit and Timeblock.
- Panels, Context and week, and Frame need a [Nerd Font](https://www.nerdfonts.com) for their icons.

## Looks

| Look | Rows | Terminal width |
|---|---|---|
| [Ribbon](looks/ribbon) | 3 | at least 84 columns |
| [Cockpit](looks/cockpit) | 3 | at least 84 columns |
| [Rail](looks/rail) | 3 | at least 84 columns |
| [Editorial](looks/editorial) | 3 | at least 84 columns |
| [Moonlit](looks/moonlit) | 2, animated | at least 65 columns |
| [Timeblock](looks/timeblock) | 2, animated | at least 65 columns |
| [Minion God](looks/minion-god) | 2, animated | at least 103 columns |
| [Plain](looks/plain) | 8 at 84 columns | follows the terminal |
| [Frame](looks/frame) | 8 at 84 columns | follows the terminal |
| [Starry panels](looks/starry-panels) | 10 at 84 columns, animated | follows the terminal |
| [Context and week](looks/context-week) | 11 at 84 columns | follows the terminal |
| [Panels](looks/panels) | 12 at 84 columns | follows the terminal |
| [Geddan](looks/geddan) | 4, for Pi | at least 34 columns |

### Ribbon

[![Ribbon](looks/ribbon/preview.png)](looks/ribbon)

### Cockpit

[![Cockpit](looks/cockpit/preview.png)](looks/cockpit)

### Rail

[![Rail](looks/rail/preview.png)](looks/rail)

### Editorial

[![Editorial](looks/editorial/preview.png)](looks/editorial)

### Moonlit

[![Moonlit](looks/moonlit/preview.gif)](looks/moonlit)

### Timeblock

[![Timeblock](looks/timeblock/preview.gif)](looks/timeblock)

### Minion God

[![Minion God](looks/minion-god/preview.gif)](looks/minion-god)

### Plain

[![Plain](looks/plain/preview.png)](looks/plain)

### Frame

[![Frame](looks/frame/preview.png)](looks/frame)

### Starry panels

[![Starry panels](looks/starry-panels/preview.gif)](looks/starry-panels)

### Context and week

[![Context and week](looks/context-week/preview.png)](looks/context-week)

### Panels

[![Panels](looks/panels/preview.png)](looks/panels)

### Geddan

[![Geddan](looks/geddan/preview.gif)](looks/geddan)
