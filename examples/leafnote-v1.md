# Leafnote v1
Leafnote is a fictional command-line notebook. This manual is a teaching fixture.

## Default export format
The default export format is Markdown. Use `leafnote export --format json` for JSON.

## Output destination
The output destination is `notes.md` in the current directory. Set a different path with `--output FILE`.

## Filter by tag
Use `leafnote export --tag garden` to select notes with the garden tag. The filter accepts one tag.

## Preview a selection
Run `leafnote list --tag garden` to preview matching titles before writing a file.
