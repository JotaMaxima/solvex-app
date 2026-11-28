# Solvex brand (app)

Written by hand because the `brand-design` skill is not installed. Tokens live in `app/globals.css`.

## Voice

Plain and exact. Solvex holds other people's money, so copy states what the program does and what it does not (no yield promises, no "guaranteed" without saying what is guaranteed). Name instructions in `code` when the user needs to know which one runs.

## Color

| Token | Light | Dark | Use |
| --- | --- | --- | --- |
| `sun` | `#f5a524` | same | Primary action, progress, chosen state |
| `sun-strong` | `#e5940f` | same | Hover of primary |
| `sun-text` | `#8a4b00` | `#ffc861` | Text and links in the accent (AA on background) |
| `ink` | `#16120d` | same | Text on `sun` |
| `paper` | `#fbfaf6` | — | Landing background |
| `destructive` | `#ef4444` | same | Errors, divert attempt |

Neutrals keep the starter's `background`/`foreground`/`border` scale. Green (`emerald`) only means "the program protected the funds" or "released".

## Type and numbers

- Inter for text, Geist Mono for amounts, signatures and addresses.
- Every amount uses `tabular-nums` (`<Amount>`), two decimals, truncated (never rounded up), with `USDC` after the number.
- Addresses and signatures are shortened with `ellipsify` and always have the full value one click away.

## Motion

- Landing: GSAP + ScrollTrigger + one Lenis instance. Nowhere else.
- App screens: Motion (`motion/react`), native scroll, 150–300 ms, no overshoot (money UI).
- `MotionConfig reducedMotion="user"` at the root; GSAP uses `matchMedia` for `prefers-reduced-motion`.
- One element is never animated by both engines.
