# Beginner guidance and rematch reliability (2026-12-16)
- Four games: an optional three-step quick guide and a read-only interactive practice question. The answers are announced through a live region; choices are keyboard-accessible native buttons. No match state, save, RNG, reward, network or audio is modified.
- Salary Fight: first-run home provides a link to Help/practice; the existing actual battle tutorial remains intact. The result button distinguishes tutorial retry and ordinary CPU battle after a client case.
- Bappai Number and Jirai Count: rematch requires all original room participants to be present and connected. Both UI and host validate readiness; mismatched old-match requests remain rejected.
- Maxi: failed rematch sends show inline feedback; a pending request prevents repeated taps and releases after five seconds, with a stale-game timer guard. Delayed rematch messages retain the match identifier.
- Offline cache updated to v17 with guide JS/CSS.
- Verification: all 66 Node tests passed (includes accessible guide interaction, real host handlers, duplicate/stale rematch and retry tests); four inline JS scripts passed syntax checks. No physical devices, audio listening or real browser pixel-level layout validation.
