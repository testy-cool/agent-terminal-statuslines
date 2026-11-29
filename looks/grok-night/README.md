# Grok Night

![Grok Night at 80 columns](preview.png)

Two framed panels in greys hold what runs out (context, limits and models) on the left and the rest on the right, and below 108 terminal columns they become one frame.

![Grok Night at 120 columns](preview-wide.png)

## Turn it on

Save `statusline.mjs`, then add this to `~/.claude/settings.json`:

```json
{ "statusLine": { "type": "command", "command": "node ~/.claude/statusline.mjs" } }
```

It needs Node 22 and a [Nerd Font](https://www.nerdfonts.com) for the icons.

## Connect your own data

Claude Code sends the context, the cache share, the 5-hour and weekly limits, the model, the effort, the session name and the folder. The values in `CUSTOM` at the top of the file come from a custom framework, and here they are made up:

- when the context is compacted
- the context over the last turns
- the other models and their efforts
- a weekly limit for one model
- the project, the branch and the age of the last save
- the index counts, the tasks and the account

Replace them with your own, or set a value to `null` to leave it out.

## How to read the meters

- The small tick on the context meter marks where compaction starts.
- The tick on a limit marks an even use of it so far.
- Beside a limit is your average rate, and when the limit runs out if that comes before its reset.
- A weekly limit turns amber at 50% and red at 80%. The 5-hour limit turns at 70% and 90%.
- A context at least 90% from the cache keeps its calm color until 80% of the window.

Most colors match the GrokNight theme of [xai-org/grok-build](https://github.com/xai-org/grok-build), whose accents come from Tokyo Night.
