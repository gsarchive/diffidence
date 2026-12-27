Diffidence and Natural Timidity
===============================

A MIDI player for the G&S Archive.

Three possibilities to explore:

1. Build TiMIDIty to WASM, render everything track by track in the browser
2. Run a server that does the TiMIDIfication and returns OGG data for each track
3. Render everything in browser as individual sound font clips. Spessa?

Possibilities NOT to explore:

* Web MIDI API. It requires a permission prompt, and may depend on the user to
  select the correct MIDI output device. Bad UX and not even that much help.

NOTE: If new modules get imported and aren't working, rebuild the import map
with `npm run imports`, optionally followed by a manual cleanup of `diffidence.html`
to remove spurious edits.
