# Bright

![Bright at 91 columns](preview.png)

A table of eight rows in whole words: a label and three columns divided by lines. A narrow terminal gets the same rows without columns.

It follows the width of the terminal, up to 120 columns.

## Turn it on

Save `statusline.mjs`, then add this to `~/.claude/settings.json`:

```json
{ "statusLine": { "type": "command", "command": "node ~/.claude/statusline.mjs" } }
```

It needs Node 22.

## Connect your own data

Claude Code sends the context, the cache share, the 5-hour and weekly limits, the model, the effort, the session name and the folder. The values in `CUSTOM` at the top of the file come from a custom framework, and here they are made up:

- when the context is compacted
- the other models and their efforts
- a weekly limit for one model
- the project
- the branch
- the age of the last save
- the index counts
- the tasks
- the account

Replace them with your own, or set a value to `null` to leave it out.

## How to read the colors

The context turns amber at 50% and red at 80%. The limits turn amber at 70% and red at 90%.
