# Closed-loop play policies, both worlds

Run 2026-12-09 on the box (RTX 3090 Ti, headless Chrome on Vulkan), `node tools/playtest/play.mjs tidewater --policy=<name> --inject`, the original island with `--flags=world=legacy`. A synthetic body plays through the real body-input chain; no keys, no test hooks.

| Policy | Moanara Isles | Original island |
| --- | --- | --- |
| tw-tour | goals reached: 4 of 4 | goals reached: 4 of 4 |
| tw-breach | verdict: PASS: at least two real jumps in three rounds | verdict: PASS: at least two real jumps in three rounds |
| tw-row | verdict: FAIL (raised both arms for 12 s and was not taken aboard) | verdict: FAIL (could not reach the boat in 90 s) |
| tw-row-boat | verdict: PASS: boarded, rowed out and back, and stepped off, by body | verdict: FAIL (raised both arms for 12 s and was not taken aboard) |
| tw-fly | verdict: FAIL (still beside the float after 50 s) | verdict: FAIL (still beside the float after 50 s) |
| tw-fly-s6b | verdict: FAIL (still beside the float after 50 s) | verdict: FAIL (still beside the float after 50 s) |
| tw-fly-mc72 | verdict: FAIL (still beside the float after 50 s) | verdict: FAIL (still beside the float after 50 s) |
