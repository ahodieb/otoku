# お得 Otoku

Is it worth buying here? A tiny offline-first web app for shopping abroad.

1. **Convert**: type the local price → ≈ £, and the UK price that would make it worth it.
2. **Compare**: add the UK price → **Buy** or **Skip**.
3. **Bookmark**: name it and save it for later.

Buy if it saves at least £75 **or** 25% of the UK price (both adjustable).
Japan tax-free refunds and US sales tax are taken into account. Rates come
from the ECB (via Frankfurter) and are cached for offline use.

**Use it:** https://ahodieb.github.io/otoku/ → *Add to Home Screen*.

No build step, no dependencies: plain HTML, CSS and ES modules.
Run locally with `python3 -m http.server`; test the maths with `node test.mjs`.
