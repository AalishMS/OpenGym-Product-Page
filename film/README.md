# The film

Thirty-two seconds, made of code: `public/film/` holds what the page plays, and
everything that makes it is here. Nothing in this folder is part of the site's
build.

It runs at 120 beats a minute and 60 frames a second, so a beat is 30 frames.
`src/film.js` is the list of shots in beats, and `score.py` is the music on the
same beats: to move something, move it in both.

- **Picture.** `src/engine.js` draws every frame dozens of times, each a little later in time and from a little elsewhere in the lens, and averages them. Motion blur, depth of field, soft shadows and smooth edges all come from that. The barbell, plates and phone have the measurements of the ones on the page (`../src/stage/`).
- **Type** weighs what it carries, as on the page: `type.py` takes Archivo at thirteen loads from its variable font, and `src/lettering.js` goes from one to the next.
- **The app** is the real one, filmed in a test with sample data. `takes/README.md` says how.
- **Sound** is synthesised by `score.py`, start to finish. There are no samples and nothing to license.

## Making it again

Needs Node, [uv](https://docs.astral.sh/uv/), ffmpeg with libx264 and SVT-AV1, a
Chromium for Playwright, and a graphics card.

```bash
cd film
npm install
npm run type          # words.json → work/type.json; again after adding a word
takes/take.sh         # the app; only after changing what is on the phone
npm run score         # work/score.wav
npm run render        # work/wide.mkv and work/tall.mkv, about ten minutes together
npm run encode        # ../public/film/, about half an hour as it is limited
```

Run one of these at a time. Two renders or encodes at once fill the memory of a
16 GB laptop and nothing gets done. `encode.sh` refuses to start beside another
ffmpeg, takes two processor cores and at most 5 GB, and says at its
top how to allow it more. `./encode.sh tall av1` makes a single file again.

To look at part of it:

```bash
node render.mjs --sheet 12 --from 460 --to 700 --quality 0.3 --out work/sheet.png   # every 12th frame, side by side
node render.mjs --at 188 --columns 1 --cell 1920 --out work/still.png               # one frame
node render.mjs --size 1080x1920 --at 188 --out work/still.png                      # the upright cut
```

Every shot is laid out twice: `set.wide` is false in the upright cut, which
phones get.
