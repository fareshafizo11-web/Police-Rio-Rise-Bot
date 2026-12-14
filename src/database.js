const Database = require("better-sqlite3");
const fs = require("node:fs");
const path = require("node:path");

const dataDir = path.join(__dirname, "..", "data");
fs.mkdirSync(dataDir, { recursive: true });

const db = new Database(path.join(dataDir, "police.sqlite"));
db.pragma("journal_mode = WAL");
db.pragma("foreign_keys = ON");
db.pragma("busy_timeout = 5000");

function initializeDatabase() {
  db.exec(`
    CREATE TABLE IF NOT EXISTS warnings (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      guild_id TEXT NOT NULL,
      user_id TEXT NOT NULL,
      username TEXT NOT NULL,
      reason TEXT NOT NULL,
      moderator_id TEXT NOT NULL,
      moderator_name TEXT NOT NULL,
      evidence_url TEXT,
      evidence_type TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      active INTEGER NOT NULL DEFAULT 1
    );

    CREATE TABLE IF NOT EXISTS audit_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      guild_id TEXT NOT NULL,
      action TEXT NOT NULL,
      warning_id INTEGER,
      user_id TEXT,
      username TEXT,
      moderator_id TEXT NOT NULL,
      moderator_name TEXT NOT NULL,
      reason TEXT,
      evidence_url TEXT,
      details TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE INDEX IF NOT EXISTS idx_warnings_active
      ON warnings(guild_id, user_id, active);
    CREATE INDEX IF NOT EXISTS idx_audit_guild_date
      ON audit_logs(guild_id, created_at);
  `);
}

const statements = {
  addWarning: db.prepare(`
    INSERT INTO warnings
      (guild_id,user_id,username,reason,moderator_id,moderator_name,evidence_url,evidence_type)
    VALUES (@guild_id,@user_id,@username,@reason,@moderator_id,@moderator_name,@evidence_url,@evidence_type)
  `),
  activeWarnings: db.prepare(`
    SELECT * FROM warnings
    WHERE guild_id=? AND user_id=? AND active=1
    ORDER BY id ASC
  `),
  countWarnings: db.prepare(`
    SELECT COUNT(*) AS total FROM warnings
    WHERE guild_id=? AND user_id=? AND active=1
  `),
  allActiveMembers: db.prepare(`
    SELECT user_id, username, COUNT(*) AS total
    FROM warnings WHERE guild_id=? AND active=1
    GROUP BY user_id, username ORDER BY total DESC, username COLLATE NOCASE
  `),
  addLog: db.prepare(`
    INSERT INTO audit_logs
      (guild_id,action,warning_id,user_id,username,moderator_id,moderator_name,reason,evidence_url,details)
    VALUES (@guild_id,@action,@warning_id,@user_id,@username,@moderator_id,@moderator_name,@reason,@evidence_url,@details)
  `),
  deactivateOne: db.prepare("UPDATE warnings SET active=0 WHERE id=? AND active=1"),
  deactivateUser: db.prepare("UPDATE warnings SET active=0 WHERE guild_id=? AND user_id=? AND active=1"),
  deactivateAll: db.prepare("UPDATE warnings SET active=0 WHERE guild_id=? AND active=1")
};

function addAuditLog(data) {
  statements.addLog.run({
    warning_id: null, user_id: null, username: null, reason: null,
    evidence_url: null, details: null, ...data
  });
}

const deactivateAllTransaction = db.transaction((guildId, moderator, affected) => {
  const result = statements.deactivateAll.run(guildId);
  addAuditLog({
    guild_id: guildId, action: "RESET_ALL", moderator_id: moderator.id,
    moderator_name: moderator.username, details: JSON.stringify({ affected })
  });
  return result.changes;
});

function closeDatabase() {
  if (db.open) db.close();
}

module.exports = {
  db, initializeDatabase, closeDatabase, statements, addAuditLog,
  deactivateAllTransaction
};
