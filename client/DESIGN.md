# How MediCare looks

Calm, clear and quick to read for tired staff in bright rooms. The paper queue ticket is the one motif.

- **Colour:** teal `brand-600` is for actions only. Navy is for text and the side menu, pale aqua for the page, white for cards. Red, amber, green and blue only ever show a status, always with a word or an icon.
- **Type:** Atkinson Hyperlegible Next, with Noto Sans Ethiopic for Amharic. Numbers in tables line up.
- **Pages:** one filled button for the next step, everything else is quiet. A list on the left, the chosen record on the right (`ListDetail`). On a phone, choosing a row moves to the record.
- **Tables:** always `DataTable`. On a phone each row becomes a block with named lines.
- **Feedback:** buttons press in, saving disables the button, a message says what was saved or what to do about an error, and a yellow bar says when live updates stop.
- **Motion:** 90 to 600 ms, and only to show what changed. Shared pieces, so every page moves the same way:
  - Pages and tab panels arrive from top to bottom (`.page-in`). The chosen mark slides between tabs, filters, rows and menu items by itself (`watchChoices`).
  - Lists use `useRows`: rows travel to their new place and a new patient is tinted for a moment. `ListDetail record={id}` brings in the chosen record.
  - Waiting shows `Loading` in the shape of the list, never the word alone. A working button has `aria-busy`.
  - Office totals count up with `Count`. Never use it for a dose, a result or a vital sign: those must be true in every frame.
  - The ticket coming out of the machine (`.paper`) is for a new queue number, a booking and the opening screen only.
  - Nothing waits for an animation: a closed dialog is gone at once and a copy fades. All of it stops for people who ask for less motion, and on paper.
- **3D:** one hospital model, on the public home page only. A still picture shows first, and the page works without it.
- **Words:** plain sentences that say what happens: "Send results to doctor", not "Submit".

It never uses gradients as decoration, emoji as icons, or colour as the only sign of a problem.
