// 005 T018: child process that replays the recorded migration-2 statements on a store file inside
// one exclusive transaction and is SIGKILLed before (`before`) or right after (`after`) COMMIT.
// Usage: node killDuringUpgrade.js <file> <before|after>   (statements as JSON on stdin)
const { readFileSync } = require('node:fs');
const { DatabaseSync } = require('node:sqlite');

const [file, mode] = process.argv.slice(2);
const statements = JSON.parse(readFileSync(0, 'utf8'));
const db = new DatabaseSync(file);
db.exec('PRAGMA journal_mode = WAL; PRAGMA synchronous = FULL;');
db.exec('BEGIN EXCLUSIVE');
for (const { kind, sql, params } of statements) {
  if (kind === 'exec') db.exec(sql);
  else if (kind === 'all') db.prepare(sql).all(...params);
  else db.prepare(sql).run(...params);
}
db.exec('PRAGMA user_version = 2');
if (mode === 'after') db.exec('COMMIT');
require('node:fs').writeSync(1, 'KILLING\n'); // proves every statement ran before the kill
process.kill(process.pid, 'SIGKILL');
