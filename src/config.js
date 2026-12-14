const splitIds = value => (value || "")
  .split(",")
  .map(item => item.trim())
  .filter(Boolean);

module.exports = {
  LEADERSHIP_ROLE_IDS: splitIds(process.env.LEADERSHIP_ROLE_IDS),
  PUNISHMENT_CHANNEL_ID: process.env.PUNISHMENT_CHANNEL_ID || "",
  LEADERSHIP_ALERT_CHANNEL_ID: process.env.LEADERSHIP_ALERT_CHANNEL_ID || "",
  INQUIRY_CHANNEL_ID: process.env.INQUIRY_CHANNEL_ID || "",
  MAX_WARNINGS: 3,
  BACKUP_INTERVAL_HOURS: Math.max(1, Number(process.env.BACKUP_INTERVAL_HOURS || 24))
};

