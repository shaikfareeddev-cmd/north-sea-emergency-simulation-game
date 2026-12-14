# Slides

Two presentation decks that explain how the game tests leadership and Agile project management skills. Both use the game's own artwork.

| Deck | Slides | Open in a browser | PDF |
|---|---|---|---|
| **Keynote** (cinematic, animated, one idea per slide) | 25 | [`keynote/index.html`](keynote/index.html) | [`keynote/keynote.pdf`](keynote/keynote.pdf) |
| **Detailed** (handout style, three examples per level) | 15 | [`detailed/index.html`](detailed/index.html) | [`detailed/detailed.pdf`](detailed/detailed.pdf) |

## Presenting

Open `index.html` in any modern browser (no server needed). Fonts load from Google Fonts, so stay online for the intended look.

| Key | Action |
|---|---|
| Right arrow, Space, click | Next reveal or next slide |
| Left arrow | Back |
| F | Fullscreen |
| N | Show speaker notes |
| Home / End | First / last slide |

On question slides in the keynote deck, the first click reveals the strong team and the second the weak team. Add `#7` to the address to jump to slide 7.

The cover slide has placeholders for course name, team names and date: edit `slides/cover.html` in the deck folder, then rebuild.

## Editing

Each deck folder holds the source: `deck.json` (slide order and fonts), `deck.css` (styles and animations), `slides/*.html` (one file per slide, with speaker notes in `<aside>`) and `img/`. After an edit, rebuild:

```bash
python3 slides/build.py
```
