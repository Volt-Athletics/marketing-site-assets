# Volt Marketing Site Assets

A place to store static assets for the Volt Athletics Webflow marketing site.

## Program preview JSON

Use the `volt-athletics:volt-program-preview-json` Claude skill to generate or refresh program preview JSON files. These files power the program preview widgets on the marketing site and are named by sport (e.g. `soccer.json`, `track_and_field.json`). Update a file in place and push to have it reflected on the site automatically.

These files are what the live program pages use today.

## Program pages (new)

`program_pages/` builds the training program pages and the program index, with a configurator and the app's real program data. See [program_pages/README.md](program_pages/README.md) for how to refresh programs, add new ones, manage images and icons, and push updates to Webflow.
