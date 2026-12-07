# Lineup Builder

A football lineup builder that runs in the browser, inspired by the old LineupBuilder.com.
It is plain HTML/CSS/JS with no build step: open `index.html`, or host the folder on GitHub Pages.

## Player syntax

| Text | Meaning |
|---|---|
| `Gerrard` | Player name |
| `Gerrard 8` | Shirt number, shown on the shirt |
| `(C) Gerrard` | Captain |
| `Gerrard [8.5]` | Rating, shown as a colored badge |
| `Gerrard \| Allen` or `Gerrard / Allen` | Substitutes, as many as you like |
| `Allen 65'` | Minute of the substitution |

Example: `(C) Gerrard 8 [8.5] | Allen 28 65' | Reserve 30`

## Controls

- Drag players anywhere on the pitch.
- Press **Enter** or double-click a player to edit the name on the pitch. **Tab** goes to the next player and **Esc** cancels.
- Drag the blue ↗ handle of the selected player to draw a movement arrow. Click an arrow and press **Delete** to remove it, or drag its end back onto the player.
- The **arrow keys** nudge the selected player. Hold **Shift** to move faster.
- Side panel: title, subtitle, coach, 15 formations, editable position labels, bench, colors and pitch style.
- **Download PNG/SVG**, or **Copy share link**, which puts the whole lineup in the URL.
  The lineup is also saved automatically in your browser.

## Development

`parser.js` contains the syntax parser and also works in Node:

```js
const { parsePlayer } = require('./parser.js');
parsePlayer("(C) Gerrard 8 | Allen 28");
```
