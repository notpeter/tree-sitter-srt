#include "tree_sitter/parser.h"

enum TokenType { TAG_START, OVERRIDE_START };

static void advance(TSLexer *lexer) { lexer->advance(lexer, false); }

static bool consume(TSLexer *lexer, int32_t c) {
  if (lexer->lookahead != c) return false;
  advance(lexer);
  return true;
}

static bool space(int32_t c) { return c == ' ' || c == '\t'; }
static bool digit(int32_t c) { return c >= '0' && c <= '9'; }
static int32_t lower(int32_t c) { return c >= 'A' && c <= 'Z' ? c + 32 : c; }

static void spaces(TSLexer *lexer) {
  while (space(lexer->lookahead)) advance(lexer);
}

static bool word(TSLexer *lexer, const char *text) {
  for (; *text; text++) {
    if (lower(lexer->lookahead) != *text) return false;
    advance(lexer);
  }
  return true;
}

static bool number(TSLexer *lexer) {
  if (!digit(lexer->lookahead)) return false;
  do { advance(lexer); } while (digit(lexer->lookahead));
  if (consume(lexer, '.')) {
    if (!digit(lexer->lookahead)) return false;
    do { advance(lexer); } while (digit(lexer->lookahead));
  }
  return true;
}

static bool coordinate(TSLexer *lexer) {
  spaces(lexer);
  if (lexer->lookahead == '+' || lexer->lookahead == '-') advance(lexer);
  if (!number(lexer)) return false;
  spaces(lexer);
  return true;
}

static bool tag(TSLexer *lexer) {
  bool closing = consume(lexer, '/');
  int32_t name = lower(lexer->lookahead);
  advance(lexer);
  if (name == 'f') {
    if (!word(lexer, "ont")) return false;
    if (!closing && space(lexer->lookahead)) {
      spaces(lexer);
      if (lexer->lookahead != '>') {
        if (!word(lexer, "color")) return false;
        spaces(lexer);
        if (!consume(lexer, '=')) return false;
        spaces(lexer);
        int32_t quote = lexer->lookahead;
        if (quote == '\'' || quote == '"') {
          advance(lexer);
          while (!lexer->eof(lexer) && lexer->lookahead != quote &&
                 lexer->lookahead != '\r' && lexer->lookahead != '\n') advance(lexer);
          if (!consume(lexer, quote)) return false;
        } else {
          bool content = false;
          while (!lexer->eof(lexer) && !space(lexer->lookahead) &&
                 lexer->lookahead != '\r' && lexer->lookahead != '\n' &&
                 lexer->lookahead != '"' && lexer->lookahead != '\'' &&
                 lexer->lookahead != '=' && lexer->lookahead != '<' &&
                 lexer->lookahead != '>' && lexer->lookahead != '`') {
            advance(lexer);
            content = true;
          }
          if (!content) return false;
        }
      }
    }
  } else if (name != 'i' && name != 'b' && name != 'u' && name != 's') {
    return false;
  }
  spaces(lexer);
  return lexer->lookahead == '>';
}

static bool override(TSLexer *lexer) {
  if (!consume(lexer, '\\')) return false;
  int32_t name = lexer->lookahead;
  advance(lexer);
  switch (name) {
    case 'a':
      if (!consume(lexer, 'n') || lexer->lookahead < '1' || lexer->lookahead > '9') return false;
      advance(lexer);
      break;
    case 'p':
      if (!consume(lexer, 'o') || !consume(lexer, 's') || !consume(lexer, '(') ||
          !coordinate(lexer) || !consume(lexer, ',') || !coordinate(lexer) ||
          !consume(lexer, ')')) return false;
      break;
    case 'i': case 'b': case 'u': case 's':
      if (lexer->lookahead != '0' && lexer->lookahead != '1') return false;
      advance(lexer);
      break;
    case 'c':
      if (!consume(lexer, '&') || lower(lexer->lookahead) != 'h') return false;
      advance(lexer);
      for (unsigned i = 0; i < 6; i++) {
        int32_t c = lower(lexer->lookahead);
        if (!digit(c) && (c < 'a' || c > 'f')) return false;
        advance(lexer);
      }
      if (!consume(lexer, '&')) return false;
      break;
    case 'f':
      if (consume(lexer, 'n')) {
        bool content = false;
        while (!lexer->eof(lexer) && lexer->lookahead != '\\' &&
               lexer->lookahead != '{' && lexer->lookahead != '}' &&
               lexer->lookahead != '\r' && lexer->lookahead != '\n') {
          advance(lexer);
          content = true;
        }
        if (!content) return false;
      } else if (!consume(lexer, 's') || !number(lexer)) {
        return false;
      }
      break;
    default: return false;
  }
  return lexer->lookahead == '}';
}

void *tree_sitter_srt_external_scanner_create(void) { return NULL; }
void tree_sitter_srt_external_scanner_destroy(void *payload) { (void)payload; }
unsigned tree_sitter_srt_external_scanner_serialize(void *payload, char *buffer) {
  (void)payload;
  (void)buffer;
  return 0;
}
void tree_sitter_srt_external_scanner_deserialize(void *payload, const char *buffer,
                                                unsigned length) {
  (void)payload;
  (void)buffer;
  (void)length;
}

bool tree_sitter_srt_external_scanner_scan(void *payload, TSLexer *lexer,
                                         const bool *valid_symbols) {
  (void)payload;
  bool is_tag = valid_symbols[TAG_START] && lexer->lookahead == '<';
  bool is_override = valid_symbols[OVERRIDE_START] && lexer->lookahead == '{';
  if (!is_tag && !is_override) return false;
  advance(lexer);
  lexer->mark_end(lexer);
  // Validate the complete construct before exposing its opening delimiter.
  if (!(is_tag ? tag(lexer) : override(lexer))) return false;
  lexer->result_symbol = is_tag ? TAG_START : OVERRIDE_START;
  return true;
}
