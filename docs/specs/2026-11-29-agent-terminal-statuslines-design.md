# A gallery of terminal agent status lines

A reader picks a status line from its picture, copies a GitHub link, and gives
the link to their coding agent. The agent reads one file and adapts the look to
the reader's own data. The collection offers layouts and colors, so it has no
installer, no engine and no settings.

Status of this document: approved on 2026-11-29.

## Scope

The repository is https://github.com/testy-cool/agent-terminal-statuslines. The
first version held twelve looks, and Starry panels was added on 2026-12-01. The layouts are the owner's own. A
look is named after its layout, never after its color scheme. Some color
palettes come from known themes, and each README credits its theme.

| Look | Agent | Picture | Width drawn on the card |
|---|---|---|---|
| Panels | Claude Code | still | 80 columns |
| Cockpit | Claude Code | still | 80 columns |
| Ribbon | Claude Code | still | 80 columns |
| Rail | Claude Code | still | 80 columns |
| Editorial | Claude Code | still | 80 columns |
| Frame | Claude Code | still | 80 columns |
| Context and week | Claude Code | still | 80 columns |
| Plain | Claude Code | still | natural width, at most 96 columns |
| Minion God | Claude Code | GIF | 86 columns |
| Starry panels | Claude Code | GIF | 80 columns |
| Moonlit | Claude Code, Pi | GIF | 80 columns |
| Timeblock | Claude Code, Pi | GIF | 80 columns |
| Geddan | Pi | GIF | 80 columns |

The picture is that wide. An animated look may draw fewer columns than its
picture, and the rest of the picture stays empty.

Plain is a table as wide as its values, so its width is measured from the
sample session at `COLUMNS=100`.

Claude Code cuts a status line at four columns less than the terminal. The
script therefore sets `COLUMNS` to the picture width plus four. Cockpit,
Ribbon, Rail and Editorial always draw 80 columns, so their READMEs say they
need an 84-column terminal. Minion God, Moonlit and Timeblock do not read
`COLUMNS` either, and their READMEs give the width each one needs. No layout is changed to fit.

Out of scope: other people's status lines, an install command, filters or
search on the page, and any code that gathers data for a private framework.

## The repository

```
README.md
LICENSE                      MIT, for the code
THIRD_PARTY.md               themes, their licenses, and the dancer frames
sample-session.json          made-up input in Claude Code's status line format
tools/                       scripts that draw the pictures and run the checks
looks/<slug>/
  README.md
  statusline.mjs             Claude Code looks
  pi.ts                      Pi looks
  preview.png                every look; first frame for an animated look
  preview.gif                animated looks
  preview-wide.png           Panels, Starry panels, Frame and Context and week, 120 columns
looks/geddan/
  pi.ts                      the copper pot that shows context
  player.ts                  plays the dancer frames inside the Pi portrait
  frames/                    the 462 dancer frames and their timing file
  LICENSE                    MIT notices of the Pi portrait package
```

Each `statusline.mjs` is complete on its own and uses only Node's built-in
modules, loaded with `import`. The originals of the three animated Claude Code
looks use `require`, which fails in an `.mjs` file, and they load a private
usage script, so both parts are replaced. No look reads other files, runs a
command, or falls back to the current folder when the input has none. It reads Claude Code's JSON from standard input,
where `used_percentage` and `current_usage` are null in a new session. Values that Claude
Code does not send, such as task counts, sit in one block of made-up constants
at the top, under a comment that tells the reader to connect their own data.
When a value is missing, the look leaves that part out.

Each look's README has the picture, one sentence on the layout, the settings
to turn it on, and a list of the values that come from a custom framework.
READMEs call it "a custom framework" and do not name it. Animated Claude Code
looks include `"refreshInterval": 1`, because Claude Code then runs the command
again every second and each run draws the next frame.

`pi.ts` exports one drawing function that takes the context usage, a width and
an animation step, and returns an array of text lines. It wraps the existing
functions, which also take color and clipping functions and, for Moonlit and
Timeblock, return one string. Pi's Timeblock moves once every two steps. A script in `tools/` imports the
function to draw its picture and to run the checks, without starting Pi. Geddan's README also says that `player.ts`
needs the Pi portrait package to show images.

## The pictures

A script in `tools/` runs each look with the sample session, reads the colored
text, and draws it one terminal cell at a time. Each cell starts at a
fixed position, and a glyph wider than its cell is scaled down to fit. A glyph
that terminals draw two cells wide, such as Minion God's lightning sign at high
usage, gets two cells. The fonts are JetBrains Mono Nerd Font Mono first, then
DejaVu Sans Mono, FreeMono and DejaVu Sans. FreeMono comes before DejaVu Sans
because its braille is one cell wide.

Pictures are drawn at twice the size they are shown. Text in a picture is at
least 12px as shown. With the padding around the frame, an 80-column picture is
at least 620px wide, and a picture of any width is shown at no less than
43 percent of its pixel width.

Every picture uses a fixed clock, because the still looks count down to a limit
reset.

For a GIF, the script moves that clock one second per frame. The sample session
leaves 10 of Timeblock's 24 slots open, and its clock face turns every four
seconds, so Timeblock repeats after exactly 20 frames and its GIF has 20. Minion
God, Starry panels and Moonlit have 28 frames. They place their stars at random each second, so
they have no exact repeat. The sample session also keeps usage moderate, because
the stars disappear as the bar fills.

Geddan's dancer has 12 frames a second. A GIF stores delays in hundredths of a
second, so its 72 frames repeat the delays 80, 80 and 90 milliseconds, which
makes six seconds in all. Geddan is drawn with
the dancer on the left and the pot on the right. A separate script joins the
dancer frames to the pot, because no other look has an image in it.

The sample session contains invented session, folder and account names, in
plain ASCII, because the looks count characters and a wide character would push
a line past its width. No picture is made from a live footer, because a live
footer shows the owner's project and session names.

## The testy.cool page

`testy.cool/tools/agent-terminal-statuslines` has the title "Terminal agent
status lines" and the line "Copy the layout, connect your own data."

Each look is drawn as HTML text, with the agent's input box. Claude Code draws
its status line below the input, and Pi draws Geddan above it. The animated
looks change frame on the page. The owner asked for HTML on 2026-11-29, in place
of pictures.

Every look has 14px text on both pages. A look wider than 66 columns takes a
whole row, and the shorter ones sit two to a row on a wide screen. Under a card, one line has the name,
the agent ("Claude Code", "Pi", or "Claude Code, Pi") and a "Copy link" button
that copies the look's GitHub folder. A card opens
`testy.cool/tools/agent-terminal-statuslines/<slug>`, which has the
drawing, the code, and a link to GitHub. Panels, Frame and Context and week are
drawn for 124 terminal columns.

The preview of a shared link is a picture, 1200 by 630, shot from the HTML of
the page. The gallery's own picture has three looks.

When a screen is narrower than a drawing, the drawing scrolls inside its
window. Its text is never below 12px, and the page itself does not scroll
sideways. The page has a small web font, so that every glyph is one cell wide.

A script in the site copies `looks/` from GitHub at a pinned commit, runs each
look and writes its rows into the site's files, and the site is built as a static export as today. A
change to a look appears after the script runs again and the site is deployed.
The copy script fails with the name of the look when a picture or file is
missing.

## Checks

- Every look runs with the sample session, with empty input and with partial
  input, at 60, 80, 100 and 120 columns. It exits 0 and prints no `undefined`,
  `NaN` or `null`.
- With the sample session, no look is wider than the width its README gives.
- No picture contains a glyph that none of the fonts has.
- The frames of an animated Claude Code look contain at least 10 different
  frames.
- Timeblock's frame 21 equals its frame 1.
- A search of the repository for a private list of names and paths finds
  nothing. The list itself stays outside the repository.
- Each look runs with an empty `HOME` in an empty folder and prints neither path.
- Someone looks at every picture before it is published.
- On the site, computed text is at least 12px and no page scrolls sideways at
  phone and desktop widths.

## Order of work

1. Panels, with its picture and README, shown to the owner.
2. The other seven still looks.
3. The four animated looks.
4. The testy.cool page as a draft. It is deployed only after the owner approves
   the draft.

## Licenses

MIT covers the code. It does not cover the dancer frames, and Geddan's README
says so. Most of the colors in Panels match the GrokNight theme of `xai-org/grok-build`,
which is under Apache-2.0, and `THIRD_PARTY.md` credits it and the Tokyo Night theme that its accents come
from. Before the other looks are published, the plan checks which of their
palettes come from a named theme and what its license asks for.

## Open points

- The four animated looks come from code that is not in a public repository
  today. Moonlit's and Timeblock's Pi versions and Geddan's pot are separate
  files there.
- Minion God's second row reports a folder count, a git branch and a log time
  from the owner's machine. Those values become made-up constants.
