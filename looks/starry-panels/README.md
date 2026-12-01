# Starry panels

![Starry panels at 80 columns](preview.gif)

Two framed panels hold what runs out (context and limits) on the left and the rest on the right. Stars come and go in the empty part of each bar. Below 112 terminal columns the panels become one frame.

![Starry panels at 120 columns](preview-wide.png)

## Turn it on

Save `statusline.mjs`, then add this to `~/.claude/settings.json`:

```json
{ "statusLine": { "type": "command", "command": "node ~/.claude/statusline.mjs", "refreshInterval": 1 } }
```

Claude Code then runs the command again every second, and each run draws the next frame. It needs Node 22, a terminal of at least 38 columns, and Claude Code 2.1.153 or later, which tells the script how wide the terminal is.

## Connect your own data

Claude Code sends the context, the cache share, the 5-hour and weekly limits, the model, the effort and the folder. The values in `CUSTOM` at the top of the file come from a custom framework, and here they are made up:

- the name
- the context over the last turns
- a weekly limit for one model
- the agent count
- the branch and the age of the last commit
- the age of the last sweep

Replace them with your own, or set a value to `null` to leave it out. Keep `reserve` as a number from 0 to 99.

100% in the context bar is the point at which Claude Code compacts. The bar assumes that Claude Code keeps 16.5% of the window free, and you can change `reserve` in `CUSTOM`.

## How to read the bars

- Beside a limit is your average rate, and when the limit runs out if that comes before its reset. Both appear once a 5-hour limit is an hour old and a weekly limit 12 hours old.
- The context turns orange at 65% and red at 80%.
- A weekly limit turns orange at 50% and red at 80%. The 5-hour limit turns at 70% and 90%.

The greys match the GrokNight theme of [xai-org/grok-build](https://github.com/xai-org/grok-build).
