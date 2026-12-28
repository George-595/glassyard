# Readers: templates that turn a photo or a message into fields

Brief: clear.

A **reader** takes something messy (a photo, later a message), a list of fields the person chose, and gives
back one value per field for the person to check. Two page templates share it:

| Template | Gives the reader | Gets back | State |
|---|---|---|---|
| Photo tagging, `/photo-tagging` | a photo and the chosen fields | the fields, filled in | built |
| Message reply, `/message-reply` | an enquiry, a price list and the chosen fields | the fields, what is missing, a drafted reply | built |

Fixed-field photo tagging is common in shop and stock software. What this adds is that the person using it picks the
fields, so one page suits any trade, and that each answer says how sure it is.

## The parts

| Part | File | What it does |
|---|---|---|
| Fields | `base-app/lib/fields.ts` | The field kinds (one of a list, several of a list, text, number, yes or no), the limits on them, the JSON schema a set of fields becomes, and the check of the reply. Pure, used by the page and the server |
| Reader | `base-app/server/services/reader.ts` | Counts the call against the limits, calls the model with the schema, checks the reply. `read` takes a photo, `draft` takes a message and the owner's prices |
| Door | `base-app/server/services/actions/reader.ts` | `read_photo`, `POST /api/readings/photo`; `draft_reply`, `POST /api/readings/message`; `reader_status` says whether live reading is on |
| Page | `base-app/src/pages/photo-tagging/` | Choose fields, add a photo, check, save, export CSV |
| Reply check | `base-app/lib/reply.ts` | The draft's schema, and `checkFigures`: whether each £ in a reply is one the owner charges. Pure |
| Page | `base-app/src/pages/message-reply/` | Paste a message, check the reply and its prices, copy it |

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

- **A price is checked by arithmetic, not by the model.** Each £ in the reply is in the owner's list, or is worked out from it
  (40 × £14), or is flagged. It is checked again on every keystroke. Amounts written without a £ are not seen, and the check
  cannot tell that a price is the wrong one for the job, or that two things added up were a choice, so the working names
  each item and the owner still reads it.
- **A link, address or long number that is not in the owner's notes is pointed out.** A customer's message could ask for one.
- **What the owner typed is never thrown away** by a failed draft, a price change or a look at another business.
- **The reply never says food is safe** for someone with an allergy: a person answers that.
- **It sends nothing.** The owner copies the reply. An app that sends adds its own mail or message connection.

## Cost and abuse

Default model `claude-sonnet-5-6` at low effort. A 1280 x 960 photo is 1,610 image
tokens (28 px patches). What a whole read costs is **not measured yet**: the model thinks before it answers and thinking is
billed as output, so do not quote a price until real reads are in the log (`reader.read`).

1. The key is only ever in the server's environment, and no page or reply holds it.
2. Each reply is capped at 4,000 tokens (thinking included) and a set at 12 fields, so an ordinary read costs at most
   about $0.08 on the default model. A photo is 4,784 tokens at most, even for a caller who skips the browser's resizing.
3. **A total in money**: `READER_BUDGET_USD` is the most all reads together may ever cost. The most this read can cost, from
   the bytes sent, is set aside before the call and swapped for what it did cost afterwards (`server/services/spend.ts`), in one database
   statement, so many at once cannot pass it. A read whose cost is not known keeps the larger figure. When another
   read would not fit, both pages say so and show the samples. To allow more, raise the figure. A spend limit on the
   key's workspace in the Claude Console is a good second lock; the app does not rely on one.
4. Counts, each kept in the database. On a public demo (`DEMO_MODE`), per visitor address: one read every 60 seconds
   (`READER_EVERY_SECONDS`) and 10 a day (`READER_VISITOR_DAILY_MAX`). Otherwise 60 an hour per person. For everyone:
   `READER_DAILY_MAX` a day (default 40). Every call that reaches the provider counts, even one it refuses.
   A demo on SQLite must name a database that outlives a restart in `READER_DATABASE_URL` (a SQLite file
   on a small volume will do), or the server refuses to start with a total set. With no total set a public demo reads nothing.
5. The demo login stays read-only except for the reader's two paths. Its assistant stays off.
6. With no key, or over a limit, the sample photos still show a prepared answer, marked as one.

## Starting an app from one

Both pages work as they are. An app whose people share what they save adds a table and a repository for it; an app that
sends replies adds its own mail or message connection.

## Done means

- **O1** Choosing, adding, editing and removing fields changes what is asked for and what comes back. *Unit and page tests.*
- **O2** A photo fills the fields through JSON-schema output, and each says clear, guess or not sure. *Server test with a
  recorded reply; one real read once a key is set.*
- **O3** A person can correct any field, save it and download a CSV. *Page test and a real browser.*
- **O4** The demo login can use this and nothing else new. *Gate test.*
- **O5** Over a limit, or with no key, the page says so and the samples still work. *Server and page tests.*
- **O7** A message gives the details, what is missing and a draft; an invented or mis-added price is flagged. *Unit, server and
  page tests; one real draft once a key is set.*
- **O6** Works on a phone and a desktop, both skins, axe clean. *Shell axe gate and screenshots.*
