# Importing from a router

Preview a personal OmniRoute or 9Router's SQLite history locally with the CLI. Use a consistent SQLite backup
(including any pending WAL changes) or a trusted read-only database. No router is discovered or synced
in the background.

```sh
tokenmaxxing router omniroute /path/to/storage.sqlite
tokenmaxxing router 9router /path/to/data.sqlite --from 2025-05-01T00:00:00Z --until 2025-06-01T00:00:00Z
```

The preview shows the UTC window, eligible requests and tokens, excluded rows and possible duplicates
within the file. It can't see your account. A window includes the start and excludes the end. Split
large histories into windows of at most `MAX_IMPORT` eligible requests. Use a final snapshot whose
prompt counts include cache reads and writes. Rows with both prompt and completion at zero are
skipped before reading cache details. The preview lists possible duplicates without dropping them.

Only for traffic you own and have **not** counted elsewhere, repeat the command on a linked computer
with `--send-untracked`. A server with router support is required. Avoid shared gateways and exclude
periods already tracked by another source. A client and a router rarely share a request ID. The server
matches router records one for one across sources by millisecond, known model label, total prompt
and output. It counts the client copy when available, otherwise the first router copy. It keeps
matching rows for replay checks. Clock differences, aliases and different accounting can hide a
match, and independent calls can look alike.

Check batch progress during the upload or run `tokenmaxxing router history` afterwards on this
computer. The history shows local upload attempts and acknowledgements. Your profile uses Copenhagen
days and the server's usage limits. Check the profile to see how much your score changed.

If a batch fails, earlier batches may have arrived. Retry the same snapshot with the same window.
Replaying unchanged rows adds no tokens. If a submitted row has the same identity and different
token counts, the server rejects that batch. Check the original snapshot before retrying. Deleting
a row from the file or reducing its usage to zero does not retract it from the account. Changing a
row ID, timestamp or model gives the request a new identity and can double count it.
See [privacy](privacy.md) for the fields read and sent.
