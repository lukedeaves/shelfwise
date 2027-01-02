# Shelfwise

A home catalogue of everything you own, and everything you'd like to: video games, board games, films and TV, music and books to start with, plus any categories you make yourself (keyrings, tools, furniture, trophies, clothing…).

It runs on one always-on machine, such as a Raspberry Pi, and you use it from any device on your home network or over Tailscale. Anyone who can reach it can browse; adding or changing anything needs a single password.

## How things are organised

Everything is stored in three layers, so the same thing owned several ways stays one item:

| Layer | What it is | Example |
|---|---|---|
| **Item** | The thing itself | Rome: Total War |
| **Edition** | A particular release | Gold Edition, 4K Blu-ray, 2nd edition hardback |
| **Copy** | One you own | on Steam; on GOG; boxed disc in the living room |

Categories that don't need editions (keyrings, tools…) hide that layer, so they're just item → copies.

On top of that:

- **Wishlist.** Want something you don't own, or a different version of something you do (own it on Steam, want it on PlayStation). Adding a matching copy ticks the wish off; "I bought it" turns a wish into a copy in one step.
- **Series.** Franchises in play or watch order. Things you don't own show as gaps, with one click to wish for them. One franchise can have both a release-order and a story-order series.
- **Links.** Remasters, remakes, spin-offs, seasons, soundtracks and adaptations. Sequels go in a series instead, which keeps the order and shows previous and next; DLC and expansions go under the item's add-ons. If an edition includes another item (a Gold Edition's expansion, a box set's films), owning the edition counts as owning those too.
- **Add-ons.** DLC, expansion packs and soundtracks live on their game's page, owned or not, rather than as items of their own.
- **Progress and activity.** Not started / in progress / finished / abandoned, a dated log of each time you played, watched, read or listened, and hours played (from the log and from Steam). Each entry can say where: one of your copies, or the cinema, streaming, TV, a library, borrowed, at a friend's.
- **Seen, not owned.** Watched something at the cinema, or read a library book? Add it with "I've watched it" (or read, played, listened to): it's logged straight away with the date and where. The Library shows what you own or want by default; choose **Seen, not owned** to see these, and Stats counts them separately. If you buy it later, add a copy and its history comes with it.
- **Loans.** Who has what, since when, and when it's due back.
- **Weeks your way.** Settings → General sets the day weeks start on (Sunday unless you change it) for the stats heatmap, the day-of-week chart and weeks in a row.
- **Your own categories and fields.** Settings → Categories. Fields can be text, numbers, dates, money, yes/no, pick-lists or tags, recorded per item, per edition or per copy. Renaming a field or an option never loses data; deleting a field archives it and its values come back if you restore it.

## Installing on a Raspberry Pi

You need Node.js 20.9 or newer (`node --version`). On Raspberry Pi OS Trixie, `sudo apt install nodejs npm` is new enough. On Bookworm, install Node from NodeSource instead.

```bash
mkdir -p ~/code && cd ~/code
git clone https://github.com/lukedeaves/home-design   # the shared look, used by all the home apps
git clone <this repository's URL> shelfwise
cd shelfwise
nano .env          # see "Settings" below; at least SHELFWISE_DATA_DIR and SHELFWISE_PASSWORD
npm run setup      # install, create the database, build (a few minutes on a Pi)
```

A minimal `.env`:

```
SHELFWISE_DATA_DIR=~/data/shelfwise
SHELFWISE_PASSWORD=choose-something
```

The build needs about 1–1.5 GB of memory; any Pi with 2 GB or more is fine.

### Run it as a service

```bash
sed -e "s|/home/YOUR_USER/code/shelfwise|$PWD|" -e "s/YOUR_USER/$USER/g" \
  deploy/shelfwise.service | sudo tee /etc/systemd/system/shelfwise.service
sudo systemctl daemon-reload
sudo systemctl enable --now shelfwise
systemctl status shelfwise
```

It's then at **http://node1:2666** (use your Pi's name) from your home network and from any device on your Tailscale network. Logs: `journalctl -u shelfwise -f`.

**Shared look:** the app uses [home-design](https://github.com/lukedeaves/home-design), which must be cloned next to it (for example `~/code/home-design` beside `~/code/shelfwise`). `npm run setup` copies it in. After updating home-design, run `npm run design:refresh` (or `npm run setup` on the Pi).

### Updating

```bash
cd ~/code/shelfwise
git pull
npm run setup
sudo systemctl restart shelfwise
```

`npm run setup` applies any database changes; your data folder is never touched by git.

## Editing and the password

Without signing in you can browse, search and filter everything except your private notes and what you paid. Signing in (the **This device** card at the top of Settings, or automatically when you try to change something) lets that device add and change things, and it stays signed in for a year. Changing `SHELFWISE_PASSWORD` signs every device out. If no password is set, anyone can edit, which is handy on your own computer but not on the Pi.

## Online lookups

When adding something, a "Look it up" box can fill in the title, year, details and cover:

| Source | For | Setup |
|---|---|---|
| Steam Store | Video games | Nothing |
| IGDB | Video games on any platform (PlayStation, Switch, Xbox, boxed PC…) | A free app at dev.twitch.tv/console (needs a Twitch account with two-factor sign-in), then `IGDB_CLIENT_ID` and `IGDB_CLIENT_SECRET` in `.env` and restart Shelfwise |
| MusicBrainz + Cover Art Archive | Music: search by artist/album, or type the barcode | Nothing (optionally `LOOKUP_CONTACT`, see below) |
| Open Library | Books: search by title/author, or type the ISBN | Nothing |
| TMDB | Films and TV | A free account at themoviedb.org → Settings → API, then `TMDB_API_KEY` in `.env` (the “API Key” or the “API Read Access Token”) and restart Shelfwise |

Settings → Online sources has a **Test** button for each switched-on source, which runs a real search and says what's wrong if it fails. Lookups run from the Pi, not your browser, and covers are saved into your data folder. Lookup sources you haven't set up simply don't appear. Films on DVD/Blu-ray can't be looked up by barcode, because TMDB has no barcode search; search by title instead.

Barcodes are only used to search, not stored (books keep their ISBN). A phone camera can't scan them here, because browsers only allow the camera on HTTPS sites. Typing the number into Look it up works, and so does a cheap USB or Bluetooth barcode scanner, which acts as a keyboard.

*This product uses the TMDB API but is not endorsed or certified by TMDB.*

## Steam library sync

1. Get a free Web API key at steamcommunity.com/dev/apikey (your account needs at least one purchase).
2. Find your 17-digit Steam ID (starts 7656…) on your Steam account details page.
3. Add `STEAM_API_KEY` and `STEAM_ID` to `.env`, then `sudo systemctl restart shelfwise`.
4. Settings → Online sources → **Sync now**.

New games land in the **Inbox** (the tray icon in the header), each with a suggested match where one looks likely. Confirm, match to something else, add as new (with its cover), or ignore (tools, soundtracks, betas). You can also accept every suggestion, or add every unmatched game, at once. A match is only suggested when the titles are the same, or the same apart from words like Edition, GOTY or Remastered, and never when their numbers differ (Black Ops II isn't Black Ops III); anything else you can still match by hand. Games from Steam don't get a progress: time played on Steam doesn't say whether you're still playing, so set Playing, Finished and so on yourself.

Releases of one game that Steam sells separately, such as Borderlands Game of the Year and its Enhanced version, are kept on one item as two editions, each with its own Steam copy and play time: matching a Steam game to an item with a different title makes it an edition of its own, and adding games as new keeps releases that differ only in packaging together (remasters stay separate). Two items that are really one can be merged afterwards from the item's Edit page (**Merge into…**). Deleting an item sends its Steam games back to the Inbox.

**Details from the Steam store.** Games added from the Inbox get their developer, publisher, genres, year, description and cover from the Steam store, and each Steam edition gets its release date. This happens in the background a moment after adding (the progress shows under Settings → Online sources), so adding a whole library stays quick. For games already in Shelfwise, use **Fill in from Steam** on the game's page, or **Fill in missing details** under Settings → Online sources, which works through every Steam game not looked up yet in the background (the store allows about 40 a minute, so a big library takes a while; it carries on where it left off if stopped). Only empty fields are filled; nothing you've typed is changed. Steam gives the date of the current store listing, so a re-released game can show a later date than its original release.

**DLC** isn't part of Steam's library list (Steam doesn't tell other apps which DLC you own), so each game's page has **Add-ons → From Steam**: Steam's list of DLC and soundtracks for that game, to tick the ones you own. Add-ons stay on the game's page rather than filling up the library; you can also add them by hand, for any game or board game. Later syncs add newly bought games to the inbox and update playtime and last played on matched copies. Nothing is ever deleted: a game Steam stops listing (a refund, say) is flagged on its copy.

If the first sync finds no games, set your Steam profile's "Game details" privacy to Public.

To sync daily, install the timer too:

```bash
for f in shelfwise-steam-sync.service shelfwise-steam-sync.timer; do
  sed -e "s|/home/YOUR_USER/code/shelfwise|$PWD|" -e "s/YOUR_USER/$USER/g" deploy/$f | sudo tee /etc/systemd/system/$f
done
sudo systemctl daemon-reload
sudo systemctl enable --now shelfwise-steam-sync.timer
systemctl list-timers shelfwise-steam-sync.timer
```

## Importing from a spreadsheet

Settings → Data. Pick a category, download its template, fill it in (or rename your own columns to match), save as CSV and send it to the Inbox. "Check it first" lists any problem rows without saving anything.

Nothing goes straight into the collection: each title waits in the **Inbox**, alongside new Steam games, with a suggested match where it looks like something you already have (the same title and year, or close to it). Confirm the match, match it to something else, add it as new or ignore it, one at a time or all at once. Suggested matches are listed first, and you can filter by source (Steam or imports) and by whether there's a suggestion. Importing the same file twice doesn't add duplicates.

- Rows with the same title and year become one Inbox entry, with a copy for each row; an **Edition** column groups them into editions.
- **Owned**: `yes` adds a copy, `want` adds a wish, `sold`/`given away`/`lost` keeps the record, `no` or blank just adds the item.
- Pick-lists match by label; several values or tags go in one cell separated by `;`.
- Dates can be `2024-03-31` or `31/03/2024`. Stores, platforms, formats and locations that don't exist yet are created.

## Backups

**From the app:** Settings → Data → *Download full backup (.zip)*. It contains a snapshot of the database, one readable JSON file per item (with its editions, copies, loans, activity, wishlist and links), your categories and series, and every photo.

**On a schedule:** `npm run backup -- <folder>` writes the same thing unzipped, and only rewrites files that changed, so the folder can live in OneDrive, Dropbox or a git repository. For example, nightly with `crontab -e`:

```
15 3 * * * cd ~/code/shelfwise && npm run --silent backup -- ~/backups/shelfwise
```

(or set `SHELFWISE_BACKUP_DIR` and run `npm run backup`). The backup folder must be outside the data folder.

**Restoring:** stop the service, copy `shelfwise.db` from a backup into your data folder and the `uploads` folder next to it, then start the service again.

## Settings

All in `.env` in the project folder:

| Setting | What it does | Default |
|---|---|---|
| `SHELFWISE_DATA_DIR` | Where the database and photos live. `~` means your home folder. | `./data` |
| `SHELFWISE_PASSWORD` | The password for making changes. | none (anyone can edit) |
| `SHELFWISE_CURRENCY` | Currency for prices, e.g. `GBP`, `EUR`, `USD`. | `GBP` |
| `SHELFWISE_PORT` | Port the Steam sync timer talks to; match it to the service. | `2666` |
| `SHELFWISE_BACKUP_DIR` | Default folder for `npm run backup`. | none |
| `TMDB_API_KEY` | Switches on film and TV lookups (the API key or the read access token). | none |
| `IGDB_CLIENT_ID`, `IGDB_CLIENT_SECRET` | Switch on IGDB game lookups, from your Twitch developer app. | none |
| `STEAM_API_KEY`, `STEAM_ID` | Switch on the Steam library sync. | none |
| `LOOKUP_CONTACT` | Optional contact text sent to MusicBrainz, which asks apps to identify themselves. Nothing personal is sent unless you put it here. | none |
| `DATABASE_URL` | Only for running migrations against a different database file. | the data folder's `shelfwise.db` |

## Scripts

| Command | What it does |
|---|---|
| `npm run setup` | Install, apply database changes and build (first install and updates) |
| `npm run dev` | Development server with live reload |
| `npm run start` | Run the built app |
| `npm run backup -- <folder>` | Back up to a folder |
| `npm run sync:steam` | Ask the running Shelfwise to sync Steam (what the timer runs) |
| `npm run typecheck`, `npm run lint` | Checks |
| `npm run db:migrate` | Apply database changes only |

## Developing

```bash
npm install
npx prisma migrate deploy   # creates ./data/shelfwise.db
npm run dev                 # http://localhost:3000
```

Built with Next.js, Prisma and SQLite. Built-in categories and their fields are defined in `src/lib/kinds.ts`; online lookups live in `src/lib/lookup/` behind a small provider interface, so new sources (for example IGDB or BoardGameGeek) can be added later.
