const assert = require('node:assert/strict');
const {spawnSync} = require('node:child_process');
const {mkdtempSync, rmSync, writeFileSync} = require('node:fs');
const {tmpdir} = require('node:os');
const path = require('node:path');
const {after, test} = require('node:test');

const directory = mkdtempSync(path.join(tmpdir(), 'subtitle-brackets-'));
after(() => rmSync(directory, {recursive: true, force: true}));
const library = path.join(directory, process.platform === 'win32' ? 'parser.dll' : 'parser.so');
const build = spawnSync('tree-sitter', ['build', '--output', library, path.resolve(__dirname, '..')], {
  encoding: 'utf8',
});
if (build.error) throw build.error;
assert.equal(build.status, 0, build.stdout + build.stderr);


function run(args) {
  args.splice(1, 0, '--lib-path', library, '--lang-name', 'srt');
  const result = spawnSync('tree-sitter', args, {
    cwd: path.resolve(__dirname, '..'),
    encoding: 'utf8',
  });
  if (result.error) throw result.error;
  assert.equal(result.status, 0, result.stdout + result.stderr);
  return result.stdout;
}

const cases = [
  ['formatting tags', '<I><b>x</b></I><u>x</u><s>x</s>', '<>'.repeat(8)],
  ['font colors', `<font color="<red>">x</font><FONT COLOR='blue'>x</FONT>`, '<>'.repeat(4)],
  ['position and alignment', String.raw`{\an8}{\pos(-12.5, +20.25)}`, '{}{()}'],
  ['style overrides', String.raw`{\i1}{\i0}{\b1}{\b0}{\u1}{\u0}{\s1}{\s0}`, '{}'.repeat(8)],
  ['color and font overrides', String.raw`{\c&HddbbAA&}{\fnArial Black}{\fs24.5}`, '{}'.repeat(3)],
  ['literal brace before position', String.raw`{{\pos(1,2)}`, '{()}'],
  ['unknown and incomplete tags', '<unknown>x</unknown> <i <font color="broken', ''],
  ['malformed attributes', '<fontcolor=red><font color=><font size="2"><i class=x></font x>', ''],
  ['malformed overrides', String.raw`{\an0}{\an10}{\pos(1,)}{\fs24.}{\fn}{\i2}{\an8\i1}`, ''],
  ['formatting inside comments', String.raw`{\note <i>hidden</i> (text)}`, ''],
  ['incomplete construct before cue boundary', '{\\pos(1,\n\n2\n00:00:03,000 --> 00:00:04,000\n<i>x</i>', '<><>'],
];

const cue = text => `1\n00:00:01,000 --> 00:00:02,000\n${text}\n`;
const extension = 'srt';

for (const [name, text, delimiters] of cases) {
  test(name, () => {
    const file = path.join(directory, `test.${extension}`);
    writeFileSync(file, cue(text));
    const tree = run(['parse', '--no-ranges', file]);
    assert.doesNotMatch(tree, /\b(?:ERROR|MISSING)\b/);
    const matches = run(['query', 'queries/brackets.scm', '--captures', file]);
    const actual = [...matches.matchAll(/capture: \d+ - (?:open|close),[^\n]*text: `([^`]*)`/g)]
      .map(match => match[1]).join('');
    assert.equal(actual, delimiters);
  });
}
