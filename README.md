# PegaToolKit

Browser tools for Pega developers. Traces and logs are opened on your computer and never uploaded.

- **Tracer viewer** (`/tracer-viewer/`) opens Pega Tracer files: the `.zip` you save from Tracer, or the `.xml` inside it, up to 2 GB.
- **Log viewer** (`/log-viewer/`) opens Pega's logs (PegaRULES, alerts, security events, data flows and more): a `.zip` with the logs of one node or of many, or any number of log files, also gzipped, up to 1 GB unzipped.
- **REST client** (`/rest-client/`) sends requests to your APIs straight from the browser, with the collections and environments you export from Postman.
- **JSON formatter** (`/json-formatter/`) lays out JSON that you paste or open, up to 100 MB, and shows where it is wrong.
- **JWT decoder** (`/jwt-decoder/`) shows the claims of a token, when it expires, and whether its signature fits your key.
- **Base64 converter** (`/base64-converter/`) turns text and files of up to 500 MB into Base64, and Base64 back into the text or file.

Use it at **[pegatoolkit.web.app](https://pegatoolkit.web.app/)**, in a current Chrome or Edge on a PC or laptop.

<a href="https://pegatoolkit.web.app/"><img src="docs/images/home.webp" width="540" alt="The PegaToolKit home page, above a trace filtered by ruleset and a log filtered by errors."></a>

## Run it

```sh
npm install
npm run dev
```

Then open [localhost:4000](http://localhost:4000/). It is always on this port. If it says that it found another Vite dev process, the server is already running: use that one, or stop it with `Ctrl+C` in its terminal.

Use Node 24 (`.nvmrc`). Some npm 10.9 releases crash while installing this project; if yours does, run `npx npm@11 install`.

| Command | Does |
|---|---|
| `npm test` | Unit tests |
| `npm run check` | Type checks |
| `npm run build` | Production build in `dist/` |
| `npm run deploy` | Builds and deploys to Firebase Hosting (see [Deploy to Firebase](#deploy-to-firebase)) |
| `npm run new:tool -- rule-diff "Rule diff"` | Adds a tool that works, to build on |
| `npm run gen:trace -- out.xml 2000` | Writes a synthetic 2000 MB trace |
| `npm run bench:trace -- trace.zip` | Times opening and searching a trace |
| `npm run gen:logs -- folder 200 4` | Writes 200 MB of synthetic logs, for 4 nodes |
| `npm run bench:logs -- logs.zip` | Times opening and searching logs |

## Deploy to Firebase

Once, on a new machine:

```sh
npx firebase-tools@16 login
npx firebase-tools@16 use --add   # pick the project; saved in .firebaserc
```

Then run `npm run deploy`. The free Spark plan is enough: these are static files only.

## Work on it

- [CONTRIBUTING.md](CONTRIBUTING.md): how to add a tool, and which file to edit for what.
- [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md): how the project is built, and what may use what.

## Search engines

- Each page's title, description, link preview and structured data come from the tool's `tool.ts`; the home page's are in `src/app/home/page.ts`. The build writes them into the HTML, and makes the sitemap.
- The build also writes the start pages into the HTML, so crawlers that run no scripts can read them. Keep their answers true when features change.
- If the site's address changes, change it in `src/app/project.ts`, `public/robots.txt` and `connect-src` in `firebase.json`; a test checks that they agree.
- `public/screenshot.webp` and `public/og.png` show a synthetic trace from `npm run gen:trace`; `screenshot-logs.webp` and `og-logs.png` show synthetic logs from `npm run gen:logs`. The pictures in this file are in `docs/images/`, the same clips as videos in `docs/videos/`, and they show the demo files, `public/demo.zip` and `public/demo-logs.zip`, with the names of operators in the trace replaced. Never use real ones.

# Log viewer

<a href="docs/videos/log-viewer.mp4"><img src="docs/images/log-viewer.webp" width="540" alt="Clip of the log viewer: dropping a zip of logs, finding the errors with a query, narrowing them to timeouts with a filter, copying those entries, and pasting them in an example AI app that explains the cause."></a>

[Watch it as a video](docs/videos/log-viewer.mp4), to pause it or see it larger (30 seconds, 4 MB).

All files are merged into one list in time order. Lines below an entry, such as a stack trace, belong to it. The line Pega adds with an exception's hash is folded into the exception, unless other threads wrote in between.

- **Logs** of all kinds that Pega writes are in one list; the **Log** filter and column tell them apart. Alerts and security and data flow events show their text, and the details name each of their values. Alerts count as warnings, so **Errors only** and `E` pass them by.
- **Search** takes Splunk-like queries; see below.
- **Filters** list the values of a field with their counts. A field with no values in the open logs, or only one, has none. Selecting one changes the query, which always says what is shown. They are hidden at first; `F` shows or hides them. The filter button in the head of each column has the same list.
- **The chart** shows entries over time by level. Drag across it to choose a time; press `0` for all time. Select a level above it to search for that level.
- **Messages** are cut to fit the list. The button beside the Message heading shows them in full, and the list then scrolls sideways.
- **Details** show all fields of an entry and its stack trace, with Pega's own frames folded. **Rules in the stack** names the activities, data transforms and other rules that were running.
- **Follow requestor** shows everything one requestor did, on every node. Users, threads and request IDs can be followed too. **Surrounding lines** shows what the file has around an entry. **Back** returns.
- **Right-click an entry** for what fits the place you click. A value can be shown only, excluded, searched for on its own or counted; a word or selected text in a message can be searched for or excluded; a time can start or end what is shown. Every entry also has entries with the same message, its surrounding lines, what all nodes logged within 10 seconds, whom to follow, and copying as text or JSON. `Shift+F10` opens the menu for the selected entry.
- **Groups** shows errors that say the same as one line, leaving out numbers and IDs, with their root cause, nodes and users.
- **Export** saves what was found as a text file that opens here again: a `.txt`, or a zip of them when the entries are from several files. **Copy text** puts the same text on the clipboard, up to 10 MB, to paste in an AI assistant or elsewhere. Check it for customer data first.

`E` and `Shift+E` step through errors and `/` goes to the search. Press `?` for all keyboard shortcuts.

Times are shown as they are in the file, until you choose a time zone above the chart. Logs do not name the zone they were written in, so check that too: it is UTC until you change it. All times then follow, also those in a table saved as CSV; times inside messages, and exported log text, stay as they are. Your choice is remembered.

What the viewer had to assume is always said. An entry without a time of its own, such as a last line that was cut off, shows that of its neighbour in italics. Files without any time, files that could not be opened, and files with some of the same entries are named under the title. Logs often have the same entries when they were saved twice, or rolled over in between: these are listed and counted once. Entries are only taken for the same when all that is known of them is, and only when one file is all in the other, or both have the same stretch without a gap up to where one of them ends. It has to have more than one time, or ten when the files name different nodes, as two nodes often log the same at the same moment. Where files have the same entries but may really have logged them twice, all stay, and the page says so. Files in UTF-8, UTF-16 and Windows-1252 are read; saved entries are in UTF-8.

Pega cuts long logger, thread and application names on the left; the viewer shows what is left of them.

## Searching logs

```
level=ERROR user!=PegaRULES "access token"
level IN (ERROR, WARN) (timeout OR refused) NOT logger=*Cache*
alert=PEGA0005 kpi>2000
"2026-01-05 09:15"
event=Login outcome=Failure
exception=*NullPointer* rule=pxCallConnector*
/took \d{4,} ms/
user=/^ann|^bo/
level=ERROR | stats count by logger, node | sort -count
| timechart span=1h count by level
| rex "took (?<ms>\d+) ms" | stats avg(ms) p95(ms) by logger
```

Words are looked for in the text of an entry, in any letter case, and all have to be there: its message, the lines below, and each part of the start of its line, such as the thread or logger. What is not in the entry itself, such as the name of its file or node, is only found by its field. A quoted text has to be in one of these parts, so a whole line copied from a file is not found. A time is found as the log writes it, but a number alone, such as `404`, is not looked for in times.

`field:value` works like `field=value`, and `-` like `NOT`. The commands are `stats`, `timechart`, `top`, `rare`, `table`, `rex`, `where`, `sort`, `head`, `tail`, `dedup` and `search`. **Syntax**, beside the search, lists the fields and has examples to run.

As in Splunk, commands take the newest entry first, whatever way the list is sorted: `head` and `dedup` keep the newest, `tail` the oldest. In `where`, `=` ignores letter case and `==` does not. **Show entries** beside a row of a table opens exactly the entries that the row counts; a row that no longer tells which those are does not have it.

This is a part of Splunk's language, not all of it: there is no `eval`, `join` or subsearch.

# Tracer viewer

<a href="docs/videos/tracer-viewer.mp4"><img src="docs/images/tracer-viewer.webp" width="540" alt="Clip of the tracer viewer: dropping a zipped trace, filtering it by ruleset, removing, adding and reordering columns, and finding a value inside the page data."></a>

[Watch it as a video](docs/videos/tracer-viewer.mp4), to pause it or see it larger (41 seconds, 10 MB).

## Views

- **Table** lists every event, begin and end separately, in file order. A trace opens in this view.
- **Tree** nests events as they ran.
- **Colours**: rows of the table and the tree have those of Pega's own Tracer. Activity processing is grey, darker where the rule number is odd; events from flows, decisions and declarative rules are orange; the database and cache are light blue. As there, a problem colours the status and not the row: orange for a warning, red for a failure, a stronger red for an exception. **Colour rows by type**, under **Display**, gives each common type its own colour instead, in blues and violets: activities, steps, data transforms, their actions, when rules, and database and data pages. Other types are then grey.
- **Waterfall** shows the tree against time.
- **Requests**: a page of a Constellation app calls the DX API several times at once, and these calls are mixed in the file. The table and the tree put the events of each request together, below a bar with its resource, interaction ID and node, as Pega's own Tracer does. Click a bar to open or close it; a coloured arrow marks a closed one with a problem inside. Traces without DX API calls stay in file order, and **Display** has **Group by request** to turn this off.
- **Overview** has lists about the whole trace: failures, exceptions, alerts, the slowest and largest events, hotspots, repeated queries and bookmarks. Select an event there to see its details; any other view then shows it in place.

The graph above the waterfall shows how deep the trace nests over time, where the problems are and where the selected event ran. Drag either of its edges to narrow the time, drag between them to move the window, or drag anywhere else, or across the ruler, to choose a new one; pinch to zoom. The waterfall then lists only the events that ran in that time, with what contains them.

The details open once you select an event. They dock to the right, or to the bottom if you choose, or open in a window of their own. Closing that window puts them back in the page. The buttons are at the top right of the details; `I` hides or shows them.

Failures and exceptions are red, warnings amber and alerts pink in every view, at least at the left edge of the row and in its status. The details of a failed step or an exception start with the error message, and the field it comes from is orange. The step page is orange when that page has messages, and opening it lists the messages above its values, where the properties they are about come first. A coloured arrow marks a collapsed row with a problem inside. The columns are at first those of Pega's own Tracer, in its order. Others, such as own time, and the order are under Display, the gear. **Save** there keeps them, with their widths and the colours, for the next time. The bar on the left switches between tools and between light and dark, shows what is stored in this browser to delete it, lists the keyboard shortcuts, and links to the source on GitHub. To open another file, drop it on the page. The theme is light until you switch it; your choice is remembered. Beside the file name, **Close** closes the file, after asking, and **Compare** opens another trace next to it. The browser also asks before going back, refreshing or closing the tab while a file is open.

## Finding the cause

- **Path bar**: what contains the selected event. Select any part to go there.
- **Hot path** (`H`) follows the slowest events down from the selected one, and stops where the time is spent.
- **Focus** (`F`) shows only the selected event and its contents, in every view and list. `Shift+F` shows the whole trace again.
- **Problems**: `E` and `Shift+E` step through warnings, failures and exceptions.

In the overview:

- **Hotspots** adds up own time per rule, type, ruleset, step method, table, interaction or requestor. Select a name to list exactly the events it counts, in the tree.
- **Repeated queries** lists queries that ran five times or more directly inside one event, which often means a loop could be one query. It goes by the query's name, as traces show it, so queries without one are left out.
- **Slowest** and **Largest** list the top 100 events by own time and by size.
- **Page messages** lists events whose primary page has messages.
- **Unmatched** lists begins without an end and ends without a begin.

**Go to line** (`G`) selects an event by its line number.

## Searching a trace

```
type=Step method=Obj-Open elapsed>0.5
is=problem NOT type=Alert
pyStatusWork=Open
primary.pyStatusWork=Open* param.OrderID=O-1
pxResults(1).pyLabel=/^[A-C]/
stepPage=pyWorkPage NOT pyStatusWork=*
"access token" OR "timed out"
```

The language is that of the [log viewer](#searching-logs), without its commands. Only what it finds is listed; in the tree, so are the events that contain it. `Enter` goes to the next match. Going to an event that the search leaves out, such as from the path bar, clears the search.

- **Fields** are the columns of the table, and `is`, for states such as `is=problem` or `is=begin`. Numbers and dates also take `<`, `<=`, `>` and `>=`; times can be `0.5` or `500ms`, sizes `50KB`, and `time` is a time of day such as `16:43`.
- **Any other name is a property**, on any page and at any depth. Letter case does not matter. More of the way makes it narrower: `Address.City`, `pxResults(2).pyLabel`, or `pyWorkPage.pyStatusWork` with the name of the page.
- **`primary.`, `param.`, `local.`, `target.` and `source.`** look at the top of that page of the event, and `page.` at the top of any. `*` stands for any levels: `primary.*.pyLabel`, or `param.*=O-1` for any parameter with that value.
- A dot before a name makes it a property when a field has the same name: `.status=Open`.
- **Filters**, at the left, list the values of each column with their counts, as in the log viewer; they are hidden at first, and `L` shows or hides them. The filter button in the head of each column has the same list. Selecting a value changes the query, and so does **Problems**, which is `is=problem`.
- **Words** are looked for in all data of an event, as the page shows it and as the file has it, and all have to be there. Put text with spaces, `=` or `|` in quotes.

In the tree a row stands for a begin and its end, so it matches when either does, and `NOT` leaves it out when either does. Suggestions for properties come from the selected event.

A search on fields alone takes no time. For properties and text only the events that the fields leave over are read from the file, so adding a field makes a search in a large trace faster.

Double-click an event in a list, or press `Enter`, to see its details. **Step Page**, **Param Page** and **Local Variables** show those values, for events that have them; clicking a step page opens its values too. Point at a value, or reach it with `Tab`, to list only the events that have it, leave those out, or copy it. The query asks for the value where it is: on that page, and for an item of a list at that position, as in `primary.pxResults(2).pyLabel=Oslo`. Right-click an event for its options, such as its details, parameter page, focus, filters and copying.
Press `?` for all keyboard shortcuts.

## Keeping and sharing

- **Bookmarks** (`B`) mark events and can have a note. They stay in this browser and come back when you open the same trace again, zipped or not. Only event positions and your notes are stored, for the 50 traces used last.
- **Copy path** copies what contains an event as text, such as `A --> B[Step-2]`.
- **Export** saves the events that the view lists as a `.txt` file for an AI assistant: all of them, or what a search, the focus or the time chosen in the waterfall leaves. In the tree and the waterfall, the events that contain what was found are listed too. The text is in [TOON](https://toonformat.dev). It starts with an overview, one line for each event with its depth, type, name, status and times. Then follows all that the file holds of each event, also its pages, messages and SQL. Nothing is left out; it is shorter than the XML as names in a list are written once, and a page that did not change since an earlier event only names the line that has it. **Copy for AI** puts the same text on the clipboard, up to 10 MB. It holds the customer data that is in the trace, so check that you may share it.
- **Copy XML**, also under Export, copies those events as they are in the file, up to 10 MB.
- **Save with contents as XML** saves an event and everything inside it as a trace that opens here and in Pega-TracerViewer.

## Compare two events

Right-click an event and choose **Select to compare**, then right-click another and choose **Compare with line**. Their properties show side by side, at first only those that differ. **Compare begin and end** does the same for one event, to show what it changed. List items are matched by their position.

## Compare two traces

Choose or drop two traces at once (no more than two), or open one and choose **Compare** beside the file name. Both runs show side by side, with a gap where an event is only in one of them.

- An event matches when its type, name, step method and step page do. Generated numbers in names are ignored. What is left between two matches is matched again without step pages, parameters and numbers, so runs on different cases still line up.
- A difference is an event that only one trace has, or one that ended with another status (`≠`). Times never count as a difference; **Change** shows how much longer the right side took.
- **Only differences** folds the rest. `N` and `P` step through the differences, and the marks beside the scrollbar show where they are.
- The other views and search work on the left trace. **Swap sides** makes the right one the left.

# REST client

Import the files you export from Postman (collections v2.0 and v2.1, environments, globals, or a zip of them), paste a cURL command, or start with an empty request. **Try with sample requests** on the start page adds a collection of them. Its requests go to httpbin.org, a public test service, and only when you press Send.

- **Variables** such as `{{host}}` come from the chosen environment, then the collection, then the globals. A request with a variable that has no value is not sent, and the page names it. `$guid`, `$timestamp`, `$isoTimestamp` and `$randomInt` work too.
- **Auth** can be Basic, a bearer token, an API key, or OAuth 2.0 with client credentials or a pasted token. A request without its own uses that of its folder or collection.
- **Bodies** are text such as JSON, forms, form data with files, or one file. A collection only has the names of files, so they have to be chosen again.
- **Responses** are shown as text, never as a page. JSON is laid out with its values untouched.
- **Export** gives collections v2.1 and environments that Postman opens, with or without secrets. What the tool does not know stays in them. The bodies of saved examples are only in an export with secrets, and only until the page is closed after the import.

It works within the limits of a web page:

- **The server has to allow this site (CORS).** If not, the browser hides the answer and does not say why. **cURL** copies the request for a terminal. In Pega, a CORS policy allows a site for an endpoint.
- An address with `http://` only works on your computer or local network, and the browser asks you first.
- A browser does not let a page send some headers, such as `Cookie`. The page says which.
- Scripts and tests are kept but not run. GraphQL, WebSocket, gRPC, cookies, the collection runner and other kinds of auth are missing.

Collections, environments and the last 100 requests are kept in the browser, without responses and without the bodies of saved examples. Passwords, tokens and variables marked as secret are not, unless **Storage** says so. A secret in a path, a text body, a script or a note can't be recognised and is stored: put it in a variable.

# JSON formatter

Paste JSON anywhere on the start page, type it, open a file of up to 100 MB, or press **Try with sample JSON**. It is laid out at once, in an editor where you can change it. Only text can be pasted: drop files on the page or open them.

- **Mistakes** are shown with their line, column and reason. What counts as valid is what the JSON standard allows, so no comments, single quotes or comma after the last value. **Go to it** selects the place.
- **Values stay as they are written.** Only the space between them changes, so long numbers, `1.0` and names that are there twice are kept.
- **Auto-formatting** lays out what you paste or open at once, and what you type when you leave the editor. Switch it off in **View settings**, and use **Format** (`Ctrl+S` or `⌘S`). Undo gives the text before it back. Up to 1 MB and 50,000 lines, counted once it is formatted, can be edited; more is only shown.
- **Fold** objects and lists one by one, or all but the outermost with **More**. Copying takes what is folded too. Open them all to edit again.
- **Find** (`Ctrl+F` or `⌘F`) looks through all of it, also what is folded, in capital and small letters. `Enter` and `Shift+Enter` step through the matches.
- **Copy** takes the text as it is shown. **More** saves it as a file, and copies or saves it minified. Up to 10 MB can be copied.

In JSON that is folded or too large to edit, a line of more than 5,000 characters is cut on the page, which says so. A file that is not UTF-8 or UTF-16 is read as Windows-1252, which the page says too. Several values in one file (JSON Lines) can't be opened.

Nothing of the JSON is stored: it is gone when you close it or leave the page.

# JWT decoder

Paste a token anywhere on the page: by itself, in an `Authorization` header, in the response of a token endpoint or in a line of a log. If there are several, choose which one is shown. Only text can be pasted. A text file that has a token can be dropped on the page.

- **Colours** show which part of the token is the header, the payload and the signature. The sections they decode to have the same.
- **Explained** lists each name with its value and what it means. Times are shown in your time zone and in UTC, and the page says whether the token has expired, by the clock of your computer. **JSON** shows the same as JSON.
- **Values stay as they are written**, so long numbers and names that are there twice are kept.
- **Check the signature** with the shared secret (as text, Base64 or a JWK), or with the public key of the issuer: a key or certificate in PEM form, a JWK, or the JWK set that the issuer has at its `jwks_uri`. The page can't load that set, so open its address and paste what it shows. It checks HS, RS, PS and ES with 256, 384 and 512, and EdDSA with Ed25519. Until you enter a key, it says that the signature is not checked.
- **Problems** are named: a part that is missing or cut off, a time in milliseconds or as a text, a name that is there twice, a token that is not signed.

That a signature fits does not mean that a server accepts the token: it also compares the issuer, the audience and more with its own settings. Of a certificate only the key is used, not its dates or issuer. Encrypted tokens (five parts) can't be decrypted, and only their header is shown. An access token without dots is a reference, with nothing in it to read.

Tokens, secrets and keys are not stored: they are gone when you close them or leave the page.

# Good to know

Traces and logs are read in pieces and only what is needed of them stays in memory, compressed. Keep the file where it is while it is open: an unzipped trace is read from it when you open an event or export, and logs when you export them.

`firebase.json` limits what a page may connect to. For all but the REST client that is only the two demo files, which a start page downloads when someone chooses **Try with sample trace** or **Try with sample log**. The browser blocks everything else.

## Differences from Pega-TracerViewer

Parsing rules are ported from [Pega-TracerViewer](https://github.com/pegasystems/pega-tracerviewer) (Apache-2.0), with these changes:

- Begin and end events are paired per requestor. Real traces mix background and foreground requestors, and pairing them together breaks the tree. Activities, steps, data transforms, their actions and when rules are paired by name as well, so that one without its end does not take that of another.
- An event whose end is missing in the file ends where the next one begins. The page says so, and `is=incomplete` finds it.
- An end event with no begin is flagged. It no longer discards every open event.
- Begin and end markers match in any letter case (`BEGIN`, `Begin`).
- Events without children, such as DB queries, count their total time as own time, so they appear under Slowest.
- Unknown event types show the name from the file.
- Compare lists a begin and its end as one row, and also reports events that ended with another status.
- A rule key without a space is shown whole instead of blank.

## Privacy

Traces and logs can hold customer data. `*.xml` and `*.log` files are ignored by git, except test fixtures; keep it that way. Zips are not ignored, so never put one with real files in the project. `public/demo-logs.zip` is a log from a trial system, with its names, addresses and ids replaced.
