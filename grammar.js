/// <reference types="tree-sitter-cli/dsl" />
// @ts-check

const tag = ($, body) => seq(alias($._tag_start, '<'), token.immediate(body), '>');
const override = ($, body) => seq(alias($._override_start, '{'), token.immediate(body), '}');

module.exports = grammar({
  name: 'srt',

  extras: _ => [],

  externals: $ => [$._tag_start, $._override_start],

  rules: {
    document: $ => seq(
      optional($._byte_order_mark),
      repeat(choice($._blank_line, $._horizontal_space, $.comment, $.subtitle)),
    ),

    subtitle: $ => prec.right(1, seq(
      optional($._horizontal_space),
      field('index', $.index),
      optional($._horizontal_space),
      $._newline,
      field('timing', $.timing),
      $._newline,
      optional(field('text', $.text)),
    )),

    index: _ => /[0-9]+/,

    timing: $ => seq(
      optional($._horizontal_space),
      field('start', $.timestamp),
      optional($._horizontal_space),
      '-->',
      optional($._horizontal_space),
      field('end', $.timestamp),
      optional($._horizontal_space),
    ),

    timestamp: _ => /[0-9][0-9]+:[0-5][0-9]:[0-5][0-9][,.][0-9]{3}/,

    text: $ => prec.right(repeat1($.text_line)),

    // Only a completely empty line ends the cue, matching VLC.
    text_line: $ => prec.right(seq(
      choice(
        alias($._text_start, $.text_content),
        seq(optional($._horizontal_space), choice(
          $._tag, $._override, $.comment, alias('<', $.text_content), alias('{', $.text_content),
        )),
      ),
      repeat(choice(
        $.text_content, $._tag, $._override, $.comment,
        alias('<', $.text_content), alias('{', $.text_content),
      )),
      optional($._newline),
    )),

    _text_start: _ => token(prec(1, /[^<{\r\n]+/)),
    text_content: _ => token(prec(2, /[^<{\r\n]+/)),

    comment: _ => /\{\\[^}\r\n]*\}/,

    _tag: $ => choice(
      $.italic_tag, $.bold_tag, $.underline_tag, $.strikethrough_tag, $.font_tag,
    ),

    italic_tag: $ => tag($, /\/?[iI][ \t]*/),
    bold_tag: $ => tag($, /\/?[bB][ \t]*/),
    underline_tag: $ => tag($, /\/?[uU][ \t]*/),
    strikethrough_tag: $ => tag($, /\/?[sS][ \t]*/),
    font_tag: $ => tag($, choice(
      /[fF][oO][nN][tT]([ \t]+[cC][oO][lL][oO][rR][ \t]*=[ \t]*("[^"\r\n]*"|'[^'\r\n]*'|[^ \t\r\n"'=<>`]+))?[ \t]*/,
      /\/[fF][oO][nN][tT][ \t]*/,
    )),

    _override: $ => choice(
      $.alignment_override, $.position_override,
      $.italic_override, $.bold_override, $.underline_override,
      $.strikethrough_override, $.color_override,
      $.font_name_override, $.font_size_override,
    ),

    alignment_override: $ => override($, /\\an[1-9]/),
    position_override: $ => seq(
      alias($._override_start, '{'), token.immediate('\\pos'), '(',
      token.immediate(/[ \t]*[+-]?[0-9]+(\.[0-9]+)?[ \t]*/), ',',
      token.immediate(/[ \t]*[+-]?[0-9]+(\.[0-9]+)?[ \t]*/), ')', '}',
    ),
    italic_override: $ => override($, /\\i[01]/),
    bold_override: $ => override($, /\\b[01]/),
    underline_override: $ => override($, /\\u[01]/),
    strikethrough_override: $ => override($, /\\[s][01]/),
    color_override: $ => override($, /\\c&[hH][0-9a-fA-F]{6}&/),
    font_name_override: $ => override($, /\\fn[^\\{}\r\n]+/),
    font_size_override: $ => override($, /\\fs[0-9]+(\.[0-9]+)?/),

    _byte_order_mark: _ => /\uFEFF/,
    _horizontal_space: _ => /[ \t]+/,
    _newline: _ => /\r?\n/,
    _blank_line: _ => /\r?\n/,
  },
});
