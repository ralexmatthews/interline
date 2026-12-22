# The board is the interface: design

Approved by Alex in chat on 2026-12-22, with the notes under "Decided by Alex". Replaces the "What players see" part of `2026-12-22-first-board-design.md`. Clickable mockup: `2026-12-22-board-mockup.html`, opened through `pnpm dev` at `/docs/superpowers/specs/2026-12-22-board-mockup.html`. Its rules are faked, and it is thrown away once this is built.

## Why

Alex's first real game stalled on the first turn. It was not clear which piece was his, how to move, or what mattered, and the map did not look like the US. The game should play like a board game, not a web page with a map on it.

## Decided by Alex

- You act on the board. Web buttons are only for what the board cannot reasonably show.
- Tapping unbuilt track shows a hammer. Tapping built track shows a way to move.
- One button opens tickets, switching between your tickets and all tickets, sorted by nearby cities.
- Your tickets' starts and destinations are marked on the map.
- Cities are joined by train track, not plain lines.
- Starter tracks are free (already done).
- After playing the mockup: replace the houses, make the station clocks a bit more abstract and color them by whose ticket it is, improve the trains, and make it obvious which city each name belongs to.

## Approaches

| Approach | Trade-off |
|---|---|
| **Act on the board (picked by Alex)** | Your eyes stay on the network. Crowded cities need care. |
| Ticket list first, map second | Easiest to learn, but plays like working through a list. |
| Guided move, claim, build steps | Clear, but the rules let players mix these freely. |

## On the board

Everything here is Claude's call unless it is listed above.

- **Map:** the lower 48 as a raised slab with coast, Great Lakes and state lines, seen at a tilt. Regions are pale tints on land only. The outline is public map data and lines up with the city positions already in `rail-map.json`.
- **Track:** unbuilt track is bare ties. Built track is a bed in the owner's color with ties and steel rails. Small posts mark the spaces.
- **Your train:** a small locomotive in your color with a pulsing ring on your turn. Rivals' trains have no ring. Each of your turns starts with the camera on your train.
- **Home:** no building. The city itself wears a thick ring in the player's color with a small pennant, so it reads as theirs and takes no room.
- **Moving:** arrows sit around your train, one per track you can take, with the toll if it is a rival's. Tap one to ride to the next city. Tap any city or built track further away to get a flag token showing moves or turns and tolls. Tap that to ride there.
- **Building:** tap unbuilt track for a hammer with its price. Tap the hammer to build. If you cannot build it, the hammer is faded and says why.
- **Claiming:** tickets waiting where your train stands lie next to it as ticket stubs. Tap one to claim it.
- **City names:** each name sits right against its own city, never nearer to another one, and never across a track if there is any other spot.
- **Destinations:** a station clock stands at each city a ticket is being carried to: a plain disc on a post in the carrier's color, with two hands and no numerals. Yours are full size with the payout under them. Rivals' are smaller, without the payout. When it is off the screen, a pointer at the edge shows the way, and tapping it takes you there.
- **Pickups:** picking a ticket in the full list plants a flag at its start and a clock at its end, so you can plan around it. This spends nothing and reserves nothing. One flagged ticket at a time.
- **Upgrades:** a wrench appears by your train in a capital, and opens the four upgrades with prices.
- **Money:** payouts, tolls, costs and grants float up from where they happen.
- **Setup:** tap a city, then its house token. Tap a track, then its hammer, marked free.
- **Two trains:** tap a train to select it. Arrows, stubs and the ring follow the selected one.

Every spend still takes two taps, so a stray tap never costs money. The arrow on a rival's track is the one exception: it shows its toll and rides at once.

## Off the board

- **Top left:** every player's color and cash. Tapping it opens rounds, settled regions and the log.
- **Top right:** tickets carried, which opens the ticket list.
- **Bottom right:** moves and builds left, and End turn. It turns your color once both are used up.
- **Menu:** new game, saved game, and final score stay as normal screens.
- Short messages explain a refusal, in the engine's own words.

## Must not happen

- Rules worked out in the UI. The engine still decides what is legal and what it costs.
- Looking like Boxcars, Rail Baron or Ticket to Ride. Track must read as real railway, never as colored slots for train pieces.
- Tokens covering each other. Arrows spread apart, and the rest move out of their way.

## Left to the builder

- Exact models, colors and spacing.
- Keeping the 6-player map smooth and readable, on a phone too.

## Not in this piece

Sound, undo, online play, the iPhone build, a tutorial.

## Done when

A new player can finish a first turn without being told how, a full game against bots works from setup to final score on a phone-sized and a desktop screen, saving still works, and `pnpm check` passes.
