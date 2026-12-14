const fs = require("node:fs");
const path = require("node:path");
const config = require("../config");
const { db } = require("../database");

function createBackup() {
  const folder = path.join(__dirname, "..", "..", "data", "backups");
  fs.mkdirSync(folder, { recursive: true });
  const stamp = new Date().toISOString().replace(/[:.]/g, "-");
  const destination = path.join(folder, `police-${stamp}.sqlite`);
  db.backup(destination);
  console.log(`تم إنشاء نسخة احتياطية: ${destination}`);
}

function scheduleBackups() {
  createBackup();
  const interval = config.BACKUP_INTERVAL_HOURS * 60 * 60 * 1000;
  setInterval(() => {
    try { createBackup(); } catch (error) { console.error("فشل النسخ الاحتياطي:", error); }
  }, interval).unref();
}

module.exports = { createBackup, scheduleBackups };
