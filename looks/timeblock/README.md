# Timeblock

![Timeblock](preview.gif)

A context bar of slots in blocks of four, with one silver slot that drifts along the open ones toward the fill, and a clock face that turns.

It draws up to 61 columns with the sample values, so the terminal needs at least 65. It does not follow the width of the terminal.

## Turn it on

Save `statusline.mjs`, then add this to `~/.claude/settings.json`:

```json
{ "statusLine": { "type": "command", "command": "node ~/.claude/statusline.mjs", "refreshInterval": 1 } }
```

Claude Code then runs the command again every second, and each run draws the next frame. It needs Node 22.

## Connect your own data

Claude Code sends the context, the model and the 5-hour and weekly limits, and the folder. The values in `CUSTOM` at the top of the file come from a custom framework, and here they are made up:

- the name
- a weekly limit for one model

Replace them with your own, or set a value to `null` to leave it out. Keep `reserve` as a number.

100% in the bar is the point at which Claude Code compacts. The bar assumes that Claude Code keeps 16.5% of the window free, and you can change `reserve` in `CUSTOM`.

## In Pi

`pi.ts` exports `draw(usage, width, step)`, which returns the bar as a list of lines. Raise `step` by one for each frame. It is the bar only, without the name, the limits and the folder.
