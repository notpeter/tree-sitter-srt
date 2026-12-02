(index) @number
(timestamp) @string.special
"-->" @operator
(text_content) @string
(comment) @comment
[
  (italic_tag)
  (bold_tag)
  (underline_tag)
  (strikethrough_tag)
  (font_tag)
] @tag
[
  (alignment_override)
  (position_override)
  (italic_override)
  (bold_override)
  (underline_override)
  (strikethrough_override)
  (color_override)
  (font_name_override)
  (font_size_override)
] @attribute
