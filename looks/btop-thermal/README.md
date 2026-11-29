# btop Thermal

![btop Thermal at 80 columns](preview.png)

One rounded frame with the session in the top border, the folder in the bottom one, and hairline gauges that shade from blue to red.

![btop Thermal at 120 columns](preview-wide.png)

It follows the width of the terminal, up to 120 columns.

## Turn it on

Save `statusline.mjs`, then add this to `~/.claude/settings.json`:

```json
{ "statusLine": { "type": "command", "command": "node ~/.claude/statusline.mjs" } }
```

It needs Node 22 and a [Nerd Font](https://www.nerdfonts.com) for the icons.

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

The frame and the shaded gauges are inspired by [btop](https://github.com/aristocratos/btop), and no code or theme file comes from it.
