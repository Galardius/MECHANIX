// Synthetic SQLite drill only. Never accepts an external database or backup path.
import assert from 'node:assert/strict';
import {mkdtempSync, readdirSync, readFileSync, rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {backup, DatabaseSync} from 'node:sqlite';
import {fileURLToPath} from 'node:url';

const migrations = fileURLToPath(new URL('../drizzle/', import.meta.url));
const files = readdirSync(migrations).filter(name => name.endsWith('.sql')).sort();
assert.deepEqual(files.slice(0, 2), ['0000_spooky_starbolt.sql', '0001_uneven_karma.sql']);

function migrate(db, name) {
  db.exec(readFileSync(join(migrations, name), 'utf8'));
  assert.equal(db.prepare('PRAGMA foreign_keys').get().foreign_keys, 1);
}

function snapshot(db) {
  assert.equal(db.prepare('PRAGMA integrity_check').get().integrity_check, 'ok');
  assert.deepEqual(db.prepare('PRAGMA foreign_key_check').all(), []);
  const schema = db.prepare('SELECT type, name, sql FROM sqlite_schema ORDER BY type, name').all();
  const rows = {};
  for (const {type, name} of schema) {
    if (type !== 'table') continue;
    assert.match(name, /^[a-zA-Z0-9_]+$/);
    rows[name] = db.prepare('SELECT * FROM "' + name + '" ORDER BY rowid').all();
  }
  return {schema, rows};
}

const temp = mkdtempSync(join(tmpdir(), 'mechanix-drill-'));
try {
  const source = new DatabaseSync(':memory:');
  try {
    migrate(source, files[0]);
    const time = '2026-01-01T00:00:00.000Z';
    const expires = '2026-01-02T00:00:00.000Z';
    source.exec(`
      INSERT INTO units VALUES ('a','Alpha','A',1,'${time}','${time}'),('b','Beta','B',1,'${time}','${time}');
      INSERT INTO roles VALUES ('viewer','Viewer',1,'${time}','${time}');
      INSERT INTO role_permissions VALUES ('viewer','view_portal','${time}');
      INSERT INTO users (user_id,unit_id,role_id,username,full_name,created_at,updated_at)
        VALUES ('u','a','viewer','test','Fixture','${time}','${time}');
      INSERT INTO sessions (session_id,user_id,unit_id,token_hash,csrf_token_hash,expires_at,idle_expires_at,revoked_at,last_seen_at,created_at)
        VALUES ('s','u','a','0000000000000000000000000000000000000000000000000000000000000000','1111111111111111111111111111111111111111111111111111111111111111','${expires}','${expires}',NULL,'${time}','${time}');
      INSERT INTO audit_logs (audit_id,actor_user_id,actor_unit_id,request_id,action,resource_type,outcome,created_at)
        VALUES ('log','u','a','r','read','equipment','success','${time}');
      INSERT INTO locations (location_id,unit_id,building,department,created_at,updated_at)
        VALUES ('la','a','A','Test','${time}','${time}'),('lb','b','B','Test','${time}','${time}');
      INSERT INTO equipment_categories (category_id,unit_id,name,created_at,updated_at)
        VALUES ('ca','a','Test','${time}','${time}'),('cb','b','Test','${time}','${time}');
      INSERT INTO equipment (eq_id,unit_id,category_id,location_id,name,family,quantity,record_kind,created_at,updated_at)
        VALUES ('e','a','ca','la','Fixture','test',3,'group','${time}','${time}');
    `);
    const initial = snapshot(source);
    let upgraded;
    for (const [index, name] of files.entries()) {
      if (index > 0) migrate(source, name);
      const expected = snapshot(source);
      if (upgraded) assert.deepEqual(expected, upgraded);
      assert.deepEqual(expected.rows.equipment, initial.rows.equipment);
      const image = join(temp, index + '.sqlite');
      await backup(source, image);
      const saved = new DatabaseSync(image, {readOnly: true});
      try {
        const target = join(temp, index + '-restored.sqlite');
        await backup(saved, target);
        const restored = new DatabaseSync(target);
        try {
          assert.equal(restored.prepare('PRAGMA foreign_keys').get().foreign_keys, 1);
          assert.deepEqual(snapshot(restored), expected);
          if (index >= 1) {
            for (const change of ["location_id='lb'", "category_id='cb'"]) {
              assert.throws(() => restored.exec('UPDATE equipment SET ' + change), /FOREIGN KEY/);
            }
          }
          if (index >= 2) {
            const t = '2026-01-01T00:00:00.000Z';
            restored.exec(
              `INSERT INTO user_identities (identity_id,user_id,provider_id,issuer,subject,is_active,created_at,updated_at) VALUES ('id-1','u','clerk','https://dev.example.test','sub_1',1,'${t}','${t}')`,
            );
            // Same subject under a different issuer is allowed (no cross-provider collision).
            restored.exec(
              `INSERT INTO user_identities (identity_id,user_id,provider_id,issuer,subject,is_active,created_at,updated_at) VALUES ('id-2','u','oidc-corp','https://sso.example.test','sub_1',1,'${t}','${t}')`,
            );
            // Duplicate (issuer, subject) must be rejected by the uniqueness constraint.
            assert.throws(
              () =>
                restored.exec(
                  `INSERT INTO user_identities (identity_id,user_id,provider_id,issuer,subject,is_active,created_at,updated_at) VALUES ('id-3','u','other','https://dev.example.test','sub_1',1,'${t}','${t}')`,
                ),
              /UNIQUE/,
            );
            // Invalid user_id foreign key must be rejected.
            assert.throws(
              () =>
                restored.exec(
                  `INSERT INTO user_identities (identity_id,user_id,provider_id,issuer,subject,is_active,created_at,updated_at) VALUES ('id-4','missing','clerk','https://dev.example.test','sub_2',1,'${t}','${t}')`,
                ),
              /FOREIGN KEY/,
            );
            // Clean up synthetic probes so snapshot/restore comparison remains clean.
            restored.exec("DELETE FROM user_identities WHERE identity_id IN ('id-1','id-2')");
          }
          if (index + 1 < files.length) {
            migrate(restored, files[index + 1]);
            upgraded = snapshot(restored);
          }
          const beforeChange = snapshot(restored);
          restored.exec('DELETE FROM role_permissions');
          assert.notDeepEqual(snapshot(restored), beforeChange);
          assert.deepEqual(snapshot(saved), expected);
          assert.deepEqual(snapshot(source), expected);
          process.stdout.write(`${name} isolated restore verified\n`);
        } finally {
          restored.close();
        }
      } finally {
        saved.close();
      }
    }
  } finally {
    source.close();
  }
} finally {
  rmSync(temp, {recursive: true, force: true});
}
