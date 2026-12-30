# Cards

Golf, Skyjo, poker, Tong-its, Pusoy, Pusoy Dos, War and Capitalism against the computer, solitaire, FreeCell and blackjack, for desktop and phone browsers. No build step or runtime dependencies.

Play at <https://pkahly.github.io/cards/>. To install it on a phone, open that page and choose:

- Android (Chrome): menu, then **Add to Home screen** or **Install app**
- iPhone (Safari): Share, then **Add to Home Screen**

```sh
npm start   # serve on http://localhost:8000
npm test    # engine, computer-player and browser tests
```

The tests need Node 22 or later and Playwright. Set it up once with `npm install && npx playwright install chromium`.

After changing any page, CSS or JavaScript file, run `npm run stamp`. It updates the version in the asset URLs so browsers never mix cached files from different releases.

After changing `assets/icons/icon.svg`, run `npm run icons` to render the PNG sizes.

## Layout

- `index.html`, `home.css`, `home.js`: landing page, where you choose a game
- `offline.js`, `sw.js`: offline play and updates, written by `npm run stamp` from [web-game-kit](https://github.com/pkahly/web-game-kit)
- `base.css`, `assets/`: styles, card art and app icons shared by every page
- `game.css`, `page.js`: styles and browser helpers shared by the games
- `deck.js`: cards, shuffling and seeded randomness
- `patience.js`: rules shared by the solitaire games
- `table.js`, `table.css`: page shared by the solitaire games, always in landscape on touch screens
- `grid.js`: rules shared by the games of swapping cards in a grid, Golf and Skyjo
- `computer.js`: computer player shared by those games
- `duel.js`, `duel.css`: page shared by those games
- `money.css`: styles shared by the games played for money, blackjack, poker, Tong-its, Pusoy and Pusoy Dos, and by War and Capitalism
- `hands.js`: poker hands, shared by poker, Pusoy and Pusoy Dos
- `rivals.js`: names and texts for the computer's players, shared by Tong-its, Pusoy, Pusoy Dos and Capitalism
- `payments.js`: payments between players, shared by Pusoy and Pusoy Dos
- `history.js`: finished games of each card game, saved in the browser's local storage
- `golf/`: six-card golf
  - `src/game.js`: rules and game state
  - `src/ai.js`: computer player
  - `src/ui.js`: browser interface
- `skyjo/`: Skyjo
  - `src/game.js`: rules and game state
  - `src/ai.js`: computer player on easy
  - `src/expert.js`: computer player on hard
  - `src/ui.js`: browser interface
- `solitaire/`: Klondike solitaire
  - `src/game.js`: rules and game state
  - `src/ui.js`: browser interface
- `freecell/`: FreeCell
  - `src/game.js`: rules and game state
  - `src/ui.js`: browser interface
- `blackjack/`: blackjack against the dealer, with play money
  - `src/game.js`: rules and game state
  - `src/ui.js`: browser interface
- `poker/`: five-card draw poker, with play money
  - `src/game.js`: rules and game state
  - `src/ai.js`: computer player
  - `src/ui.js`: browser interface
- `tongits/`: Tong-its, a Philippine rummy game, with play money
  - `src/game.js`: rules and game state
  - `src/ai.js`: computer players
  - `src/ui.js`: browser interface
- `pusoy/`: Pusoy, or Chinese poker, with play money
  - `src/game.js`: rules and game state
  - `src/ai.js`: computer players
  - `src/ui.js`: browser interface
- `pusoy-dos/`: Pusoy Dos, the Philippine Big Two, with play money
  - `src/game.js`: rules and game state
  - `src/ai.js`: computer players
  - `src/ui.js`: browser interface
- `war/`: War, a game of pure luck
  - `src/game.js`: rules and game state
  - `src/ui.js`: browser interface
- `capitalism/`: Capitalism, also called President, for six players
  - `src/game.js`: rules and game state
  - `src/ai.js`: computer players
  - `src/ui.js`: browser interface

To add a game, give it its own folder with an `index.html`, and link to it from the landing page.

URL options for testing: `?seed=5` fixes the shuffles, `?delay=20` sets the pause between automatic moves in milliseconds.

Card art: Adrian Kennard, CC0. See [assets/cards/SOURCE.md](assets/cards/SOURCE.md).
