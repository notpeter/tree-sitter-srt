const assert = require('node:assert/strict');
const {spawnSync} = require('node:child_process');
const {mkdtempSync, rmSync, writeFileSync} = require('node:fs');
const {tmpdir} = require('node:os');
const path = require('node:path');
const {after, test} = require('node:test');

const directory = mkdtempSync(path.join(tmpdir(), 'tree-sitter-srt-'));
after(() => rmSync(directory, {recursive: true, force: true}));

function parse(source) {
  const file = path.join(directory, 'test.srt');
  writeFileSync(file, source);
  const result = spawnSync('tree-sitter', ['parse', '--no-ranges', file], {
    cwd: path.resolve(__dirname, '..'),
    encoding: 'utf8',
  });
  if (result.error) throw result.error;
  return result;
}

const cue = '1\n00:00:01,000 --> 00:00:02,000\nHello!';
const emptyCue = '1\n00:00:01,000 --> 00:00:02,000\n';
const valid = [
  ['no final newline', cue, 1, 1],
  ['period milliseconds', cue.replaceAll(',', '.'), 1, 1],
  ['mixed millisecond separators', cue.replace('01,000', '01.000'), 1, 1],
  ['CRLF', `${cue}\n\n${cue}\n`.replaceAll('\n', '\r\n'), 2, 2],
  ['UTF-8 BOM', `\uFEFF${cue}\n`, 1, 1],
  ['UTF-8 dialogue', cue.replace('Hello!', '\u65e5\u672c\u8a9e \u00e9 \ud83c\udfb5'), 1, 1],
  ['horizontal padding', ' \t1 \t\n\t00:00:01,000\t-->\t00:00:02,000 \t\n  Hello!  \n', 1, 1],
  ['whitespace-only line does not separate cues', `${cue}\n \t\n${cue}\n`, 1, 5],
  ['spaces-only text line', cue.replace('Hello!', 'Before\n   \nAfter'), 1, 3],
  ['tabs-only text line', cue.replace('Hello!', 'Before\n\t\t\nAfter'), 1, 3],
  ['whitespace before empty separator', `${cue}\n \t\n\n${cue}`, 2, 3],
  ['whitespace at EOF', `${cue}\n\n \t`, 1, 1],
  ['blank document', ' \t\r\n\r\n \t', 0, 0],
  ['empty cue at EOF', emptyCue, 1, 0],
  ['empty cue with blank lines', `${emptyCue}\n\n`, 1, 0],
  ['cue with whitespace-only text', `${emptyCue} \t\n\n`, 1, 1],
  ['cue with whitespace-only text at EOF', `${emptyCue} \t`, 1, 1],
  ['empty cue before dialogue', `${emptyCue}\n${cue}`, 2, 1],
  ['consecutive empty cues before dialogue', `${emptyCue}\n\n${emptyCue.replace(/^1/, '2')}\n\n${cue.replace(/^1/, '3')}`, 3, 1],
  ['empty cue after dialogue', `${cue}\n\n${emptyCue}`, 2, 1],
  ['empty cue between dialogue cues', `${cue}\n\n${emptyCue}\n${cue}`, 3, 2],
  ['empty cues with CRLF and whitespace outside cues', `${emptyCue}\n \t\n${emptyCue}\n${cue}`.replaceAll('\n', '\r\n'), 3, 1],
  ['CRLF whitespace-only text', `${cue}\n \t\n${cue}\n\n${cue}`.replaceAll('\n', '\r\n'), 2, 6],
  ['numeric dialogue', cue.replace('Hello!', '123'), 1, 1],
  ['indented numeric dialogue', cue.replace('Hello!', ' \t123'), 1, 1],
  ['timestamp-like dialogue', cue.replace('Hello!', '2\n00:00:03,000 --> 00:00:04,000'), 1, 2],
  ['large document', Array.from({length: 200}, (_, i) => cue.replace(/^1/, String(i + 1))).join('\n\n'), 200, 200],
];

for (const [name, source, subtitles, lines] of valid) {
  test(name, () => {
    const result = parse(source);
    assert.equal(result.status, 0, result.stdout + result.stderr);
    assert.doesNotMatch(result.stdout, /\b(?:ERROR|MISSING)\b/);
    assert.equal((result.stdout.match(/\(subtitle\b/g) || []).length, subtitles);
    assert.equal((result.stdout.match(/\(text_line\b/g) || []).length, lines);
    assert.equal((result.stdout.match(/start: \(timestamp\b/g) || []).length, subtitles);
    assert.equal((result.stdout.match(/end: \(timestamp\b/g) || []).length, subtitles);
  });
}

const formatting = [
  ['adjacent tags', '<i>x</i><b>y</b><u>z</u>', [2, 2, 2, 0], 1, 1],
  ['nested multiline tags', '<i><b>x\ny</b></i>', [2, 2, 0, 0], 1, 2],
  ['font colors', '<font color="#aabbdd">x</font><font color=red>y</font>', [0, 0, 0, 4], 1, 1],
  ['uppercase tags', '<I>x</I><B>y</B><U>z</U><FONT COLOR=\'red\'>a</FONT>', [2, 2, 2, 2], 1, 1],
  ['tag-only line', '<i></i>\r\n<b>x</b>', [2, 2, 0, 0], 1, 2],
  ['indented tags', ' \t<i>x</i>  ', [2, 0, 0, 0], 1, 1],
  ['unclosed tag before whitespace-only line', `<i>x\n \t\n${cue}`, [1, 0, 0, 0], 1, 5],
  ['literal and malformed tags', '<unknown>x</unknown> 2 < 3 <i <font color="broken', [0, 0, 0, 0], 1, 1],
];

for (const [name, text, tags, subtitles, lines] of formatting) {
  test(name, () => {
    const result = parse(cue.replace('Hello!', text));
    assert.equal(result.status, 0, result.stdout + result.stderr);
    assert.equal((result.stdout.match(/\(subtitle\b/g) || []).length, subtitles);
    assert.equal((result.stdout.match(/\(text_line\b/g) || []).length, lines);
    for (const [i, tag] of ['italic_tag', 'bold_tag', 'underline_tag', 'font_tag'].entries()) {
      assert.equal((result.stdout.match(new RegExp(`\\(${tag}\\b`, 'g')) || []).length, tags[i], tag);
    }
  });
}

const invalid = [
  ['missing index', cue.replace('1\n', '')],
  ['missing arrow', cue.replace('-->', '')],
  ['invalid arrow', cue.replace('-->', '->')],
  ['invalid minutes', cue.replace('00:00:01,000', '00:60:01,000')],
  ['invalid seconds', cue.replace('00:00:01,000', '00:00:60,000')],
  ['wrong millisecond separator', cue.replaceAll(',', ':')],
  ['short milliseconds', cue.replace('01,000', '01,00')],
  ['long milliseconds', cue.replace('01,000', '01,0000')],
];

const comments = [
  ['inline comment', cue.replace('Hello!', String.raw`Hello {\translator note} world`), 1, 1],
  ['comment-only text', cue.replace('Hello!', String.raw`{\translator note}`), 1, 1],
  ['empty and adjacent comments', cue.replace('Hello!', String.raw`{\}{\note}{literal}`), 2, 1],
  ['formatting inside comment', cue.replace('Hello!', String.raw`{\note <i>hidden</i>}`), 1, 1],
  ['comment and override', cue.replace('Hello!', String.raw`{\note}{\an8}Hello`), 1, 1],
  ['comments outside cues', `{\\before}\n\n${cue}\n\n{\\between}\n\n${cue}\n\n{\\after}`, 3, 2],
  ['comment-only document', String.raw`{\note}`, 1, 0],
  ['unclosed comment at boundary', cue.replace('Hello!', `{\\unfinished\n\n${cue}`), 0, 2],
  ['comment with CRLF', cue.replace('Hello!', '{\\note}\nHello').replaceAll('\n', '\r\n'), 1, 1],
];

for (const [name, source, count, subtitles] of comments) {
  test(name, () => {
    const result = parse(source);
    assert.equal(result.status, 0, result.stdout + result.stderr);
    assert.doesNotMatch(result.stdout, /\b(?:ERROR|MISSING)\b/);
    assert.equal((result.stdout.match(/\(comment\b/g) || []).length, count);
    assert.equal((result.stdout.match(/\(subtitle\b/g) || []).length, subtitles);
    assert.doesNotMatch(result.stdout, /\(italic_tag\b/);
    if (name === 'comment and override') {
      assert.match(result.stdout, /\(alignment_override\b/);
    }
  });
}

test('comment highlighting', () => {
  const file = path.join(directory, 'comment.srt');
  writeFileSync(file, cue.replace('Hello!', String.raw`{\note <i>hidden</i>}`));
  const result = spawnSync('tree-sitter', ['query', 'queries/highlights.scm', file], {
    cwd: path.resolve(__dirname, '..'),
    encoding: 'utf8',
  });
  if (result.error) throw result.error;
  assert.equal(result.status, 0, result.stdout + result.stderr);
  assert.equal((result.stdout.match(/capture: \d+ - comment,/g) || []).length, 1);
  assert.doesNotMatch(result.stdout, /capture: \d+ - tag,/);
});

const overrides = [
  ['all alignment positions', Array.from({length: 9}, (_, i) => `{\\an${i + 1}}`).join(''), {alignment_override: 9}],
  ['integer position', String.raw`{\pos(100,200)}Text`, {position_override: 1}],
  ['decimal position', String.raw`{\pos(-12.5, +20.25)}Text`, {position_override: 1}],
  ['extra position brace', String.raw`{{\pos(100,200)}Text`, {position_override: 1}],
  ['italic toggle', String.raw`{\i1}Text{\i0}`, {italic_override: 2}],
  ['bold toggle', String.raw`{\b1}Text{\b0}`, {bold_override: 2}],
  ['underline toggle', String.raw`{\u1}Text{\u0}`, {underline_override: 2}],
  ['strikethrough toggle', String.raw`{\s1}Text{\s0}`, {strikethrough_override: 2}],
  ['hex BGR color', String.raw`{\c&HddbbAA&}Text`, {color_override: 1}],
  ['font name with spaces', String.raw`{\fnArial Black}Text`, {font_name_override: 1}],
  ['Unicode font name', `{\\fn\u65e5\u672c\u8a9e}Text`, {font_name_override: 1}],
  ['integer font size', String.raw`{\fs24}Text`, {font_size_override: 1}],
  ['decimal font size', String.raw`{\fs24.5}Text`, {font_size_override: 1}],
  ['mixed HTML and overrides', String.raw`<b>{\an8}{\i1}Text{\i0}</b>`, {alignment_override: 1, italic_override: 2}],
  ['override-only line', '{\\an8}\r\nText', {alignment_override: 1}, 1, 2],
  ['indented override', ' \t{\\an8}Text', {alignment_override: 1}],
  ['override before whitespace-only line', `{\\an8}\n \t\n${cue}`, {alignment_override: 1}, 1, 5],
  ['incomplete override at cue boundary', `{\\pos(1,\n\n${cue}`, {}, 2, 2],
  ['unknown and malformed overrides', String.raw`{\an0}{\an10}{\i2}{\b2}{\u2}{\s2}{\pos(x,y)}{\c&H123&}{\c&HGG0000&}{\fn}{\fsbig}{literal}`, {}],
  ['HTML strikethrough', '<s>Text</s><S>Text</S>', {}],
];

for (const [name, text, counts, subtitles = 1, lines = 1] of overrides) {
  test(name, () => {
    const result = parse(cue.replace('Hello!', text));
    assert.equal(result.status, 0, result.stdout + result.stderr);
    assert.equal((result.stdout.match(/\(subtitle\b/g) || []).length, subtitles);
    assert.equal((result.stdout.match(/\(text_line\b/g) || []).length, lines);
    const nodes = [...result.stdout.matchAll(/\((\w+_override)\b/g)].map(match => match[1]);
    assert.equal(nodes.length, Object.values(counts).reduce((total, count) => total + count, 0));
    for (const [node, count] of Object.entries(counts)) {
      assert.equal(nodes.filter(name => name === node).length, count, node);
    }
    if (name === 'HTML strikethrough') {
      assert.equal((result.stdout.match(/\(strikethrough_tag\b/g) || []).length, 4);
    }
  });
}

for (const [name, source] of invalid) {
  test(name, () => {
    const result = parse(source);
    assert.equal(result.status, 1, result.stdout + result.stderr);
    assert.match(result.stdout, /\b(?:ERROR|MISSING)\b/);
  });
}

test('formatting tag highlighting', () => {
  const result = spawnSync('tree-sitter', [
    'query', 'queries/highlights.scm', 'examples/sample.srt',
  ], {
    cwd: path.resolve(__dirname, '..'),
    encoding: 'utf8',
  });
  if (result.error) throw result.error;
  assert.equal(result.status, 0, result.stdout + result.stderr);
  assert.equal((result.stdout.match(/capture: \d+ - tag,/g) || []).length, 10);
  assert.equal((result.stdout.match(/capture: \d+ - attribute,/g) || []).length, 13);
  assert.equal((result.stdout.match(/capture: \d+ - string.special,/g) || []).length, 4);
});
