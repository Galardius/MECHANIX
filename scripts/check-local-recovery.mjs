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
          if (index >= 3) {
            const t = '2026-01-01T00:00:00.000Z';
            // Multiple NULL serial/asset numbers in same unit are allowed
            restored.exec(
              `INSERT INTO equipment (eq_id,unit_id,category_id,location_id,name,family,quantity,record_kind,serial_number,asset_number,created_at,updated_at) VALUES
                ('eq-null-1','a','ca','la','Null1','test',1,'individual',NULL,NULL,'${t}','${t}'),
                ('eq-null-2','a','ca','la','Null2','test',1,'individual',NULL,NULL,'${t}','${t}'),
                ('eq-uniq-1','a','ca','la','Uniq1','test',1,'individual','SN-001','AS-001','${t}','${t}')`,
            );
            // Duplicate non-null (unit_id, serial_number) and (unit_id, asset_number) rejected
            assert.throws(
              () =>
                restored.exec(
                  `INSERT INTO equipment (eq_id,unit_id,category_id,location_id,name,family,quantity,record_kind,serial_number,asset_number,created_at,updated_at) VALUES ('eq-dup-sn','a','ca','la','DupSn','test',1,'individual','SN-001',NULL,'${t}','${t}')`,
                ),
              /UNIQUE/,
            );
            assert.throws(
              () =>
                restored.exec(
                  `INSERT INTO equipment (eq_id,unit_id,category_id,location_id,name,family,quantity,record_kind,serial_number,asset_number,created_at,updated_at) VALUES ('eq-dup-as','a','ca','la','DupAs','test',1,'individual',NULL,'AS-001','${t}','${t}')`,
                ),
              /UNIQUE/,
            );
            // Batch 5A tables FK integrity & CASCADE behavior
            restored.exec(
              `INSERT INTO maintenance_schedules (sched_id,unit_id,eq_id,title,frequency,policy,is_external_vendor,anchor_iso,next_due_iso,is_archived,created_at,updated_at)
               VALUES ('sch-1','a','e','Monthly PM','monthly','fixed_calendar',0,'2026-01-01','2026-02-01',0,'${t}','${t}')`,
            );
            restored.exec(
              `INSERT INTO inspection_templates (template_id,unit_id,title,model,version,items_json,is_archived,created_at,updated_at)
               VALUES ('tpl-1','a','Template','single_equipment',1,'{"requireNaJustification":true,"items":[]}',0,'${t}','${t}')`,
            );
            restored.exec(
              `INSERT INTO signed_inspections (inspection_id,unit_id,eq_id,template_id,sched_id,template_title_snapshot,template_version,inspection_date,technician_user_id,signature_name,result,signature_status,failed_items_count,items_snapshot_json,signed_at)
               VALUES ('insp-1','a','e','tpl-1','sch-1','Template',1,'2026-01-01','u','Tech','passed_with_issues','signed_and_filed',1,'[]','${t}')`,
            );
            restored.exec(
              `INSERT INTO corrective_actions (action_id,unit_id,eq_id,source_inspection_id,title,description,severity,status,due_iso,reported_by_user_id,assignee_name,created_at,updated_at)
               VALUES ('ca-1','a','e','insp-1','Fix','Detail','high','open','2026-01-08','u','Tech','${t}','${t}')`,
            );
            restored.exec(
              `INSERT INTO corrective_action_history (history_id,action_id,actor_user_id,actor_role,action_label,note,created_at)
               VALUES ('hist-1','ca-1','u','technician','opened','note','${t}')`,
            );
            restored.exec(
              `INSERT INTO return_to_service_logs (rts_id,unit_id,eq_id,previous_status,new_status,authorized_by_user_id,authorized_role,reason,created_at)
               VALUES ('rts-1','a','e','maintenance','active','u','technician','Checked ok','${t}')`,
            );
            restored.exec(
              `INSERT INTO operational_alerts (alert_id,unit_id,severity,title,detail,target_route,eq_id,source_action_id,is_resolved,created_at)
               VALUES ('al-1','a','error','Alert','Detail','/tasks','e','ca-1',0,'${t}')`,
            );
            restored.exec(
              `INSERT INTO alert_reads (alert_id,user_id,read_at) VALUES ('al-1','u','${t}')`,
            );
            // Duplicate composite PK in alert_reads rejected
            assert.throws(
              () =>
                restored.exec(
                  `INSERT INTO alert_reads (alert_id,user_id,read_at) VALUES ('al-1','u','${t}')`,
                ),
              /UNIQUE|PRIMARY KEY/,
            );
            // Bad FK rejected
            assert.throws(
              () =>
                restored.exec(
                  `INSERT INTO return_to_service_logs (rts_id,unit_id,eq_id,previous_status,new_status,authorized_by_user_id,authorized_role,reason,created_at)
                   VALUES ('rts-bad','a','missing-eq','maintenance','active','u','technician','Reason','${t}')`,
                ),
              /FOREIGN KEY/,
            );
            // Verify CASCADE deletes on alert_reads and corrective_action_history
            restored.exec("DELETE FROM operational_alerts WHERE alert_id = 'al-1'");
            assert.equal(restored.prepare("SELECT COUNT(*) AS c FROM alert_reads WHERE alert_id = 'al-1'").get().c, 0);
            restored.exec("DELETE FROM corrective_actions WHERE action_id = 'ca-1'");
            assert.equal(restored.prepare("SELECT COUNT(*) AS c FROM corrective_action_history WHERE action_id = 'ca-1'").get().c, 0);
            // Clean up remaining synthetic probes in reverse FK order
            restored.exec("DELETE FROM return_to_service_logs WHERE rts_id = 'rts-1'");
            restored.exec("DELETE FROM signed_inspections WHERE inspection_id = 'insp-1'");
            restored.exec("DELETE FROM inspection_templates WHERE template_id = 'tpl-1'");
            restored.exec("DELETE FROM maintenance_schedules WHERE sched_id = 'sch-1'");
            restored.exec("DELETE FROM equipment WHERE eq_id IN ('eq-null-1','eq-null-2','eq-uniq-1')");
          }
          if (index >= 4) {
            const t = '2026-01-01T00:00:00.000Z';
            // equipment_metadata FK + CASCADE
            restored.exec(
              `INSERT INTO equipment (eq_id,unit_id,category_id,location_id,name,family,quantity,record_kind,created_at,updated_at)
               VALUES ('eq-meta-1','a','ca','la','MetaEq','test',1,'individual','${t}','${t}')`,
            );
            restored.exec(
              `INSERT INTO equipment_metadata (eq_id,unit_id,service_vendor,coverage_status,updated_at)
               VALUES ('eq-meta-1','a','Tuttnauer','מכוסה מלא','${t}')`,
            );
            assert.throws(
              () =>
                restored.exec(
                  `INSERT INTO equipment_metadata (eq_id,unit_id,updated_at) VALUES ('missing-eq','a','${t}')`,
                ),
              /FOREIGN KEY/,
            );
            restored.exec("DELETE FROM equipment WHERE eq_id = 'eq-meta-1'");
            assert.equal(restored.prepare("SELECT COUNT(*) AS c FROM equipment_metadata WHERE eq_id = 'eq-meta-1'").get().c, 0);

            // contacts + vendor_certificates FK & SET NULL on contact delete
            restored.exec(
              `INSERT INTO contacts (contact_id,unit_id,name,role_title,department_or_vendor,kind,phone,is_archived,created_at,updated_at)
               VALUES ('cnt-1','a','Vendor','Service','Domain','vendor','',0,'${t}','${t}')`,
            );
            restored.exec(
              `INSERT INTO vendor_certificates (cert_id,unit_id,vendor_name,contact_id,certificate_type,certificate_number,issued_iso,expires_iso,verification_status,is_archived,created_at,updated_at)
               VALUES ('cert-1','a','Vendor','cnt-1','Annual','VND-1','2026-01-01','2027-01-01','pending_verification',0,'${t}','${t}')`,
            );
            restored.exec("DELETE FROM contacts WHERE contact_id = 'cnt-1'");
            assert.equal(restored.prepare("SELECT contact_id FROM vendor_certificates WHERE cert_id = 'cert-1'").get().contact_id, null);
            restored.exec("DELETE FROM vendor_certificates WHERE cert_id = 'cert-1'");

            // knowledge_entries unit+code uniqueness
            restored.exec(
              `INSERT INTO knowledge_entries (doc_id,unit_id,code,kind,title,summary,is_archived,created_at,updated_at)
               VALUES ('kb-1','a','FLT-01','fault','Title','Summary',0,'${t}','${t}')`,
            );
            assert.throws(
              () =>
                restored.exec(
                  `INSERT INTO knowledge_entries (doc_id,unit_id,code,kind,title,summary,is_archived,created_at,updated_at)
                   VALUES ('kb-2','a','FLT-01','fault','Dup','Summary',0,'${t}','${t}')`,
                ),
              /UNIQUE/,
            );
            restored.exec("DELETE FROM knowledge_entries WHERE doc_id = 'kb-1'");

            // unit_certificate_settings default FK
            restored.exec(
              `INSERT INTO unit_certificate_settings (unit_id,alert_window_days,updated_at) VALUES ('a',45,'${t}')`,
            );
            restored.exec("DELETE FROM unit_certificate_settings WHERE unit_id = 'a'");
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
