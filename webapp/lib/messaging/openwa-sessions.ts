export function openWaSessions() {
  const primary = process.env.OPENWA_SESSION_ID?.trim();
  const backup = process.env.OPENWA_BACKUP_SESSION_ID?.trim();
  if (!primary) return [];
  const sessions = [{ id: primary, secret: process.env.OPENWA_WEBHOOK_SECRET, role: "primary" }];
  if (backup && backup !== primary) {
    sessions.push({ id: backup, secret: process.env.OPENWA_BACKUP_WEBHOOK_SECRET, role: "backup" });
  }
  return sessions;
}
