# Card index layout

Reserve the upper-left **30% of card width × 32% of card height** for a stacked rank and suit. At 1500 × 2100 this is the rectangle x=0–450, y=0–672. This zone takes priority over every subject, rank band, accent field and ornamental motif in future illustrations.

The illustration contains no text or suit symbols. Set the index separately using real typography, as demonstrated in `index-proof.html` and `index-overlay.css`. The proof is an art integration proposal; it does not change the live game or publish the atlas.

- Inset the index 5% of card width from the top and left. Its text column is 24% of card width.
- Rank: bold Georgia with serif fallback, font size 20% of card width, line height 1. Suit: standard text glyph, size 18% of card width, stacked underneath. Avoid emoji and ornamental blackletter for the index.
- At 120px card width the rank is 24px and the suit is 21.6px. The two-digit `10` is included in both player and dungeon proofs.
- Player cards use red `#c8372b` for Hearts/Diamonds or blue `#294f73` for Spades/Clubs over bone `#f1eadc`.
- Dungeon cards use bone `#f1eadc` over charcoal `#11151a`. The art keeps the red/blue suit accent; the readable index uses the inverse neutral treatment. Dark blue directly on charcoal is too low in contrast.
- Always render an opaque rectangle of the deck ground under the index, covering the reserved zone. This prevents generated texture or a future crop from obscuring the number or suit. It is a separate layout layer, never painted into the source PNG.

The eight accepted v4 composition proofs are unchanged. All have room for the actual index; the separate opaque ground makes the result dependable. Open `index-proof.html` through a local HTTP server to inspect the overlay at 250px, 120px and 60px widths. The checkbox outlines the full reserved area. No second index is assumed at bottom-right by the current atlas.

For future images use the generated v5 atlas prompts unchanged. Those prompts now explicitly reserve the measured zone. Keep the existing upper-right badge strip quiet as well.
