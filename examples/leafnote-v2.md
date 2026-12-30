# Leafnote v2
Leafnote is a fictional command-line notebook. This manual is a teaching fixture.

## Default export format
The default export format is JSON. Use `leafnote export --format markdown` for Markdown.

## Output destination
The output destination is standard output. Add `--output FILE` to write the result to a file.

## Filter by tag
Repeat the tag filter to require every listed tag. For example, `leafnote export --tag garden --tag spring` selects notes with both tags.

## Preview a selection
Run `leafnote export --preview` to preview matching titles without writing a file.

## Image attachments
Use `leafnote export --images` to include image attachments as file paths in each record.
