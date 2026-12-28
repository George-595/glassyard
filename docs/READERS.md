# Readers: templates that turn a photo or a message into fields

Brief: clear.

A **reader** takes something messy (a photo, later a message), a list of fields the person chose, and gives
back one value per field for the person to check. Two page templates share it:

| Template | Gives the reader | Gets back | State |
|---|---|---|---|
| Photo tagging, `/photo-tagging` | a photo and the chosen fields | the fields, filled in | this change |
| Message reply | an enquiry, a price list and the chosen fields | the fields, what is missing, a drafted reply | next |

Fixed-field photo tagging is common in shop and stock software. What this adds is that the person using it picks the
fields, so one page suits any trade, and that each answer says how sure it is.

## The parts

| Part | File | What it does |
|---|---|---|
| Fields | `base-app/lib/fields.ts` | The field kinds (one of a list, several of a list, text, number, yes or no), the limits on them, the JSON schema a set of fields becomes, and the check of the reply. Pure, used by the page and the server |
| Reader | `base-app/server/services/reader.ts` | Counts the call against the limits, calls the model with the schema, checks the reply. The source is `{ photo }` now and `{ text }` next |
| Door | `base-app/server/services/actions/reader.ts` | `read_photo`, `POST /api/readings/photo`; `reader_status` says whether live reading is on |
| Page | `base-app/src/pages/photo-tagging/` | Choose fields, add a photo, check, save, export CSV |

## Decisions

- **The field list is the form.** What the person chose to ask for and what comes back are the same rows, so there
  is no separate results screen. Each filled row says "Clear", "A guess" or "Not sure" with a short reason. No percentages:
  a model's own confidence number is not a measured probability.
- **Null means "not sure".** Every field is required in the schema and may be null, so the model has a way to say it cannot
  tell. An option is matched without regard to capitals. A value that is not on the person's list becomes "not sure".
- **The person saves.** Nothing is kept until they press Save.
- **Property names in the schema are `f1`, `f2`…**, never the person's words. Labels and options reach the model as data.
- **Photos are made smaller in the browser** (1280 px on the long side, JPEG) before they are sent. That caps what a
  photo costs, and drops the location a phone writes into it. The server never stores the photo.
- **Saved items stay in the browser** in this template. An app that needs them shared adds a table and a repository;
  the public demo must not have one, because every visitor there shares one login and would see everyone's photos.

## Cost and abuse

Default model `claude-sonnet-5-6` at low effort. A 1280 x 960 photo is 1,610 image
tokens (28 px patches). What a whole read costs is **not measured yet**: the model thinks before it answers and thinking is
billed as output, so do not quote a price until real reads are in the log (`reader.read`).

1. The key is only ever in the server's environment, and no page or reply holds it.
2. Each reply is capped at 8,000 tokens (thinking included) and a set at 12 fields, so one read costs at most about $0.11 on the default model
   (a little more if a refusal moves it to a fallback model),
   even for a caller who skips the browser's resizing (4,784 image tokens at most).
3. Every call that reaches the provider counts, even one it refuses. Limits, counted in the database: 6 reads an hour per visitor address on the demo login (60 per person otherwise)
   and `READER_DAILY_MAX` reads a day for everyone (default 40).
4. **The hard stop is a monthly spend limit on the key's own workspace in the Claude Console**, set before the key is
   given to the server. The public demo's database is in memory and the server sleeps when idle, so its counts start again
   after every sleep or restart: the limits in 3 slow a stranger down and the workspace limit is what stops them.
5. The demo login stays read-only except for this one path. Its assistant stays off.
6. With no key, or over a limit, the sample photos still show a prepared answer, marked as one.

## What goes where

The working template is in the public repo: the live demo is built from it, and a stranger can only be shown what it
contains. The private paid templates repo gets the same page plus what a client app needs next: a saved-items table
and ready-made field sets per trade.

## Done means

- **O1** Choosing, adding, editing and removing fields changes what is asked for and what comes back. *Unit and page tests.*
- **O2** A photo fills the fields through JSON-schema output, and each says clear, guess or not sure. *Server test with a
  recorded reply; one real read once a key is set.*
- **O3** A person can correct any field, save it and download a CSV. *Page test and a real browser.*
- **O4** The demo login can use this and nothing else new. *Gate test.*
- **O5** Over a limit, or with no key, the page says so and the samples still work. *Server and page tests.*
- **O6** Works on a phone and a desktop, both skins, axe clean. *Shell axe gate and screenshots.*
