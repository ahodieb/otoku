# otoku — お得

Offline-first PWA: "is this cheaper enough abroad to buy here?" Replaces
`../Should i buy it.xlsx` (in the trippie folder).

## Rule

Buy if saving ≥ £75 **or** ≥ 25% of the UK price (both editable in settings).
Price here → tax adjustment → £ at the stored rate → compare with UK price.

- Japan: shelf prices include 10% tax; tax-free shopping (≥ ¥5,500 incl.)
  refunds it, so net = price / 1.1. The old sheet used price × 0.9, which
  overstates the refund slightly (£56.53 vs £55.97 on ¥12,980).
- USA: sales tax is added (default 8.3%).
- Tax chip in the verdict toggles the adjustment per item (shop doesn't do
  tax-free, second-hand, tax-free state).

## Flow

Three stages, top to bottom, each optional after the first:

1. **Convert**: local price → ≈ £, plus "buy if UK ≥ £X".
2. **Compare**: add the UK price → Buy/Skip, savings, "buy at ≤ ¥X".
3. **Bookmark**: add a name and save.

UK price alone also works (shows the target "buy at ≤ ¥X"). Saved items
missing either price sit in **To check**; with both they're **Checked**.
To-check items follow today's rate; checked items keep the rate they were
decided at. Sections start collapsed (state remembered).

Nothing is deleted directly: swipe left → **Archive** (Archived section).
Swiping an archived row shows **Restore** and **Delete**; Delete (and
"Delete forever" in the form) needs a second tap within 3 s. List rows use
`.line`/`.track`/`.act`; `.row` is the settings sheet's class.

`dev/demo.html` (localhost) replaces saved items with `dev/demo.json`
(30 fake items) and keeps settings.

## Look

Light only, square corners everywhere, no shadows or tints. Ink text,
hairline rules, underlined inputs; green/red only for the verdict.
Hand-written CSS (~150 lines); no UI library, since most bring
rounded/soft defaults.

## Files

No build step, no dependencies. Plain ES modules served as static files.

- `calc.js`: pure maths + country profiles. `node test.mjs` checks it
  against rows from the spreadsheet.
- `app.js`: UI, localStorage (`shouldibuy.v1`), rate fetch, export/import.
- `sw.js`: cache-first offline shell. **Bump `VERSION` on every change**
  or installed copies keep serving the old files.
- Fonts: IBM Plex Sans/Mono TTFs copied from `../printouts/node_modules`.
  The title uses `IBMPlexSansJP_700Bold-otoku.ttf`, subset to お得 only
  (4.5 KB): `pyftsubset <Plex JP Bold> --text="お得"`. Re-subset if the
  title text changes. Brand red `--brand: #bc002d` (distinct from Skip red).

## Rates

Frankfurter (ECB daily reference, `api.frankfurter.dev`), falling back to
`open.er-api.com`. No keys, CORS-enabled. Fetched on open/online when older
than 6 h; the header shows the rate date and turns red after 7 days. Each
saved item stores the rate it was decided at.

## Running / deploying

- Local: `python3 -m http.server 8765` here → http://localhost:8765/
  (service worker is skipped on localhost; add `?sw` to test offline).
- This folder is its own git repo: `github.com/ahodieb/otoku`, commits as
  the personal gmail (repo-local `user.email`). Push via keychain creds.
- GitHub Pages serves `main` / root at https://www.abdallahhodieb.com/otoku/
  (custom domain of the user site; blocked by the corp firewall on the work Mac).
  Deploy = bump `VERSION` in `sw.js`, commit, push. Pages' CDN caches for
  ~10 min; after that, opening the app fetches the new `sw.js`, which takes
  over and the page reloads itself once (`controllerchange` in app.js).
