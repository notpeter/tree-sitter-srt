# tree-sitter-srt

A [Tree-sitter](https://tree-sitter.github.io/tree-sitter/) grammar for
[SubRip (SRT) subtitles](https://www.loc.gov/preservation/digital/formats/fdd/fdd000569.shtml).

## Syntax tree

```scheme
(document
  (subtitle
    index: (index)
    timing: (timing
      start: (timestamp)
      end: (timestamp))
    text: (text
      (text_line)
      (text_line))))
```

- Each cue requires a numeric index and a timing line. Text is optional; empty
  cues have no `text` field. A completely empty line or EOF ends the cue.
- Timestamps use `HH:MM:SS,mmm`; the non-standard `HH:MM:SS.mmm` form is also
  accepted, including mixed separators within a cue. Hours may exceed two digits,
  minutes and seconds range from 00 to 59, and milliseconds have exactly three digits.
- Horizontal whitespace is allowed around indices, timestamps, and `-->`.
- Cues are separated by completely empty lines, matching VLC. Lines containing
  only spaces or tabs remain `text_line` nodes inside a cue, so following lines
  stay in that cue until an empty line or EOF. Whitespace outside cues is allowed.
- LF and CRLF line endings, an initial UTF-8 BOM, leading/trailing blank lines,
  and a final text line without a newline are supported.
- Each `text_line` includes its line ending, when present, and contains
  `text_content`, comment, and formatting tag nodes. Text indentation, punctuation,
  Unicode, and formatting are preserved verbatim.
- Case-insensitive `<i>`, `<b>`, `<u>`, `<s>`, and `<font color="#aabbdd">` tags and
  their closing tags produce `italic_tag`, `bold_tag`, `underline_tag`,
  `strikethrough_tag`, and `font_tag` nodes. Font colors may be double-quoted,
  single-quoted, or unquoted; named colors are accepted too. Tags receive syntax
  highlighting. Angle brackets are exposed as anonymous child tokens.
- Tags are recognized independently, allowing nested formatting and formatting
  across text lines without requiring balanced tags. Unknown or incomplete tags
  remain text.

The following [ASS-style overrides](https://aegisub.org/docs/latest/ass_tags/)
are recognized as individual, highlighted nodes:

- `{\an1}` through `{\an9}`: `alignment_override`.
- `{\pos(100,200)}`: `position_override`; signed integer or decimal coordinates
  and horizontal whitespace around coordinates are accepted. An extra opening
  brace, as in `{{\pos(100,200)}`, remains literal text before the node.
- `{\i1}` / `{\i0}`: `italic_override`.
- `{\b1}` / `{\b0}`: `bold_override`.
- `{\u1}` / `{\u0}`: `underline_override`.
- `{\s1}` / `{\s0}`: `strikethrough_override`.
- `{\c&HddbbAA&}`: `color_override`; exactly six hexadecimal digits in BGR order.
- `{\fnArial Black}`: `font_name_override`; a nonempty name, including spaces.
- `{\fs24}` or `{\fs24.5}`: `font_size_override`.

Recognized overrides expose brace tokens, and position overrides also expose
parenthesis tokens. Editors can use `queries/brackets.scm` for matching.

Each recognized override has its own pair of braces. Other closed `{\...}`
blocks, including unknown commands and combined blocks such as `{\an8\i1}`,
produce `comment` nodes highlighted as comments. Comments are allowed within
cue text and outside cues. They end at the first `}` and cannot span text lines;
unclosed blocks remain text within cues. Formatting inside comments is not
parsed. Overrides also cannot span text lines. The parser identifies these
instructions but does not render their effects.

This grammar checks syntax. It does not enforce sequential indices, timing
order, duration, or line-length limits. Missing blank separators make subsequent
lines part of the same cue's text. WebVTT headers and positioning fields appended
to timing lines are not supported.

## License

Copyright (c) Peter Tripp

[MIT License](LICENSE)
