# Program pages

Builds the voltathletics.com training program pages (`/training-programs/<sport>`) and the program index from Volt's smart programs, and pushes them to Webflow. Each page has a configurator: pick days, session length, season, position and program length, and it shows the week the app would build. The weeks come from core's own program builder run on prod data, so the site matches the app.

## Quick start

Preview what's already built:

```sh
program_pages/refresh --no-fetch          # rebuild pages from the last export (no core, no prod)
cd program_pages/out && python3 -m http.server 8765
# open http://127.0.0.1:8765/configurator/index.html
```

Refresh everything from prod:

```sh
program_pages/refresh                                  # all programs
program_pages/refresh football basketball              # only these keys from programs.json
program_pages/refresh --icons ~/Downloads/smart_programs.har   # also fetch new or changed icons
```

A full refresh takes about 10 minutes. It ends with a check; if the check prints problems, fix them before committing.

### What a refresh needs

- A core checkout with the `smart_programs:export_previews` rake task, at `~/projects/core` or set with `CORE=/path/to/core`. It uses `core-env` when installed, otherwise runs `bin/rails` in core directly, so core's normal local setup must work.
- The `claude` CLI signed in, with access to the volt-postgres (prod read-only) connector. The export reads prod through it.
- Node 18+ and Python 3.

Optional settings for the core task: `JOBS=4` (programs fetched at once), `MODEL=haiku` (model used for the prod queries), `REUSE_FETCH=1` (rebuild from core's cached prod data without querying again).

## Common jobs

### Update existing programs

Programs change in the app's smart-program admin, not here. To pick up changes (new weeks, exercises, focus items, emphasis grades):

1. If any icons changed or new injury/focus items were added, save the admin program list first (see [Icons](#icons)).
2. Run `program_pages/refresh` (add `--icons <file>` if you saved the list).
3. Read the output: the icon step lists any icons still missing, prune lists files it deleted, and check must end with "look right".
4. Review the diff and commit. Only programs whose data changed get a new "Sample week updated" date.

### Add a new program

1. Save the admin program list and run `program_pages/refresh --icons <file>`. The icon step prints "in the app but not on the site" for each program missing here, with its ID, group, and a warning if it fails the app's readiness check. Don't add a program that fails readiness; athletes can hit a dead end in it.
2. Add an entry to `programs.json` (fields below). A program with a live Webflow page gets `webflow_slug`. A program without one gets `slug` (its future URL) and `shell` (the `webflow_slug` of a similar page whose layout it borrows).
3. Run `program_pages/refresh --icons <file>` again. Its page, index card and icon are built, and check confirms them.

Example:

```json
{ "key": "skiing", "label": "Skiing", "gid": "<global id from the icon step>", "group": "Athletic Performance", "slug": "skiing", "shell": "golf" }
```

### Remove a program

Delete its entry from `programs.json` and refresh. Prune deletes its data file, icon and any thumbnails no other page uses.

### Tactical programs with tiers

Military, Law Enforcement and Fire & Rescue each have three smart programs (Foundations, Maintenance, Performance) shown as one page with a Tier option. The page entry lists them in `tiers`; each tier program also has its own entry with `tier_of` so its data is exported, but it gets no page or index card.

## Getting changes to Webflow

The pages run on Webflow from the **Programs (new)** CMS collection, one item per program page (tier programs that only feed another page get no item). `webflow.cjs` turns each built page into its item's fields and points them at this repo's files on jsDelivr, pinned to the commit you push from.

| In Webflow | What it does | How it changes |
|---|---|---|
| Programs (new) collection | Each item holds the page body, closing sections, SEO title and description, index group and icon link. All-Around Athlete's item also holds the index's sample week. | `webflow.cjs --push` |
| Programs (new) template page | Shows an item's fields inside the site's header and footer | Designer only |
| Training Programs (new) page | The index: three card lists (one per Group) and a sample-week list, all read from the collection | Updates itself when items change |

They live at `/training-programs/<slug>` and `/training-programs`. The old collection and index sit at `/training-programs-old`. Until go-live, the new template and index keep a password and a noindex tag.

### Push an update

After any refresh, data change or change to the files the pages load:

1. Run the refresh (or `program_pages/refresh --no-fetch` for code-only changes) and make sure the check ends with "look right".
2. Commit and push. The script stops if `data/`, `images/`, `configurator.css` or the page scripts have uncommitted changes, or if the commit isn't on GitHub yet, because jsDelivr can only serve pushed commits.
3. `node program_pages/webflow.cjs` is a dry run: it writes each item's fields to `out/webflow/<key>.json` and prints their sizes. Add program keys to limit it, e.g. `node program_pages/webflow.cjs football`.
4. `node program_pages/webflow.cjs --push` updates the existing items and creates new programs as draft items. It publishes nothing.
5. For a new program, open its draft item in the Webflow CMS, review it, and set it ready to publish.
6. Publish in Webflow. A publish sends out the whole site, including anyone else's unpublished edits, so check with the other site editors first. To publish only to the staging site (voltathletics.webflow.io), untick the custom domain.

The script reads the Webflow API key from 1Password (Marketing vault, "Webflow CMS API Key") with the `op` CLI, so 1Password may ask you to approve. The key can only read and write CMS items. Don't copy it into files or the terminal.

### Done by hand in Webflow

- **Removing a program:** archive its item. The script never deletes items.
- **Groups:** the collection's Group options must match the `group` names in `programs.json` exactly; the push stops on a missing one. A new group also needs its own card list on the index.
- **Index sample week:** its list is sorted by name with a limit of 1, so it shows All-Around Athlete, the first name alphabetically and the only item with a sample week (`PREVIEW_KEY` in `index.cjs`). Webflow rejects filters on that page, so if a program that sorts earlier is added, or you change `PREVIEW_KEY`, adjust that list in the Designer.
- **Layout:** changing the template or the index layout is Designer work. The API can't connect fields to page elements.

### After merging to main

Each page loads files from the commit it was pushed from. After merging this work to main, run `webflow.cjs --push` from main and publish, so no page depends on a branch that gets deleted.

## programs.json

| Field | Meaning |
|---|---|
| `key` | ID used for file names and the local preview URL (`out/configurator/<key>.html`) |
| `label` | Name shown on the site |
| `gid` | The smart program's global ID in the app |
| `group` | Index section: `Athletic Performance`, `Strength & Fitness` or `Tactical Readiness` (the app's grouping) |
| `webflow_slug` | URL slug of the existing Webflow page; that page is the layout the build fills in |
| `slug`, `shell` | For programs with no Webflow page yet: the URL slug, and which page's layout to borrow |
| `tiers`, `tier_of` | Tactical tiers (see above) |
| `defaults` | Options the page opens on, when the app's first option isn't right, e.g. `{"Anatomy": "Female"}` for Field Hockey |
| `keep_page_copy` | Keep the Webflow page's own hero and goal copy instead of the app's (Cross Country, so it doesn't duplicate Running) |
| `note` | Free text for the next person |

The top-level `defaults` applies to every page (`Anatomy: Male`).

## Images and icons

All images are committed under `images/` so the live pages can load them from this public repo (through jsDelivr) without touching the app's servers. Every image is generated or fetched by the refresh; don't edit them by hand. Prune removes any image no page uses.

| Folder | What | Where it comes from | How it updates |
|---|---|---|---|
| `images/movements/` | Exercise thumbnails on the day cards (male and female versions) | The app's movement images; the export lists their URLs | Automatic on every refresh (`images.cjs`); `manifest.json` records a fingerprint of each file's source link so changed images re-download (the links themselves stay out of the repo) |
| `images/focus-icons/` | Icons for focus items, mostly injury prevention (knee, shoulder, ...) | Uploaded per item in the smart-program admin | Needs `--icons <file>` (see below); `manifest.json` stores core's checksum and whether the icon is tinted |
| `images/program-icons/` | One icon per program page, shown on the index (tier programs don't need one) | Uploaded per program in the smart-program admin | Needs `--icons <file>`; checksums in `manifest.json` |
| `images/activity/` | Activity type icons (warm-up, primer, drill, finisher, conditioning, workout) on the day cards and training stack | Copied once from the native app (`client_react_native` `app/images/icons/.../*@3x.png`) | By hand, only if the app's icons change |

### Icons

The export knows which program and focus icons exist and their checksums, but can't download them: their links need prod's signing key. The admin program list in the web app has working links, so the icon step reads them from a saved copy of that list:

1. Sign in to the web app as a user with smart-program admin access and open Content Library > Smart Programs (`/content-library/smart-programs`).
2. Open DevTools > Network, reload, and find the `smart_programs` request (`/api/smart_program_admin/smart_programs`).
3. Save it: right-click > Save all as HAR, or copy the response into a `.json` file.
4. Run `program_pages/refresh --icons <that file>`.

The step downloads only icons that are new or changed, checks each against core's checksum, and lists anything still missing. This is read-only; nothing is changed in the admin. Delete the saved file afterwards (a HAR can contain session details).

## How a refresh works

| Step | Script | Output |
|---|---|---|
| Export every program from prod and build its weeks in memory with core's builder | core rake task `smart_programs:export_previews` | `export/<gid>.json` (gitignored) |
| Download new or changed icons | `icons.cjs` | `images/focus-icons/`, `images/program-icons/` |
| Keep only what the pages show | `site_data.cjs` | `data/<gid>.json`, `versions.json` |
| Download exercise thumbnails the pages use | `images.cjs` | `images/movements/` |
| Fetch the live Webflow pages to use as layouts | `refresh` (curl) | `live/` (gitignored) |
| Build each program page | `configurator.cjs` | `out/configurator/<key>.html` (gitignored) |
| Build the index | `index.cjs` | `out/configurator/index.html` |
| Delete files no page uses | `prune.cjs` (`--dry-run` to preview) | |
| Check every page | `check.cjs` | fails on a missing H1, sample week, image or icon |

`data/` and `images/` are what the live pages load; `out/` is local preview only and isn't committed.

The export covers every variant, session length and program length the configurator offers, plus the alternate starting week some short plans use (e.g. a 4-week off-season plan that starts in Strength Capacity).

## How the pages behave

- **Everything is in the HTML.** Each page ships its default sample week, options, timeline and copy as plain HTML, so search engines and AI tools that don't run scripts see the real program. `configurator.js` only loads the program's data file on the first interaction and swaps the week.
- **Shared code.** `page_render.js` and `site_lookup.js` render the same markup in Node (build) and the browser (configurator).
- **Defaults.** Pages open on the first option of each dimension in the app's order (or the program's `defaults`), at the variant's recommended days and session length, as a 12-week plan.
- **Updated date.** `versions.json` stores a fingerprint of what each program's page shows; the "Sample week updated" date moves only when that changes, not when something the page doesn't show (like an icon) changes.
- **Picks in the URL.** Choices are written to the URL (`?position=lineman&days=3`) so a configured week can be shared.
- **Search basics.** `seo.cjs` sets the title, description, canonical link, ExercisePlan data, one H1, real H2s, alt text, related-program links and the app download and coaches sections.

## Files

| File | Job |
|---|---|
| `refresh` | Runs every step above |
| `programs.json` | Which programs get pages, and their settings |
| `site_data.cjs` | Slims the export into `data/` |
| `icons.cjs`, `images.cjs`, `prune.cjs` | Fetch icons, fetch thumbnails, delete unused files |
| `configurator.cjs`, `index.cjs` | Build program pages and the index from the live Webflow layouts |
| `seo.cjs` | Head tags, headings and the added page sections |
| `page_render.js`, `site_lookup.js`, `configurator.js`, `configurator.css` | Page markup, week lookup, browser behaviour and styles (these ship to the site) |
| `shell.cjs` | Helpers for replacing parts of the Webflow markup |
| `check.cjs` | Health check |
| `webflow.cjs` | Turns built pages into Webflow CMS items and pushes them (see [Getting changes to Webflow](#getting-changes-to-webflow)) |
