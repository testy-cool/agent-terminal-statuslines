# Geddan

![Geddan](preview.gif)

A copper pot whose broth rises with the context, beside a dancer who cooks while the agent works. It is for Pi.

## The pot

`pi.ts` exports `draw(usage, width, step, visual, facts)`, which returns four lines. Raise `step` by one every 350 ms. `visual` is `{ working: true }` while the agent works and `{ served: true }` when the work is done. `facts` are up to three lines of your own, and the context line goes after the first one. Below 34 columns it draws only the facts.

## The dancer

`frames/` has 426 working frames, 36 ending frames and `clip.json`. They are 96 by 96 pixels at 12 frames a second. `player.ts` plays them in the portrait of [pi-agent-portrait](https://github.com/testy-cool/pi-agent-portrait): the working frames repeat, and the ending plays once after the work succeeds.

`player.ts` needs Pi, a terminal that shows images, and a portrait that accepts a frame override (`setFrameOverride`). The public version of pi-agent-portrait did not have that override on 2026-11-29, so use the file as a pattern until it does.

## License

The MIT license in `LICENSE` covers the code. It does not cover the dancer frames.
