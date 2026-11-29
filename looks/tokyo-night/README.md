# Tokyo Night

![Tokyo Night at 80 columns](preview.png)

Two columns: the context, week and compaction gauges on the left, the models, folder and session on the right.

It always draws 80 columns, so the terminal needs at least 84.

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
- the tasks

Replace them with your own, or set a value to `null` to leave it out.

## How to read the colors

The context turns amber at 50% and red at 80%. The limits turn amber at 70% and red at 90%.

The colors come from the [Tokyo Night](https://github.com/enkia/tokyo-night-vscode-theme) theme by Enkia, except the text color.
