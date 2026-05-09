import Database from 'better-sqlite3';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';

const __dirname = dirname(fileURLToPath(import.meta.url));
const DB_PATH = join(__dirname, '..', 'bb-bot.db');

let db;

export function initDb() {
  db = new Database(DB_PATH);
  db.exec(`
    CREATE TABLE IF NOT EXISTS scheduled_posts (
      id        INTEGER PRIMARY KEY AUTOINCREMENT,
      caption   TEXT    NOT NULL,
      image_url TEXT,
      platforms TEXT    NOT NULL,
      scheduled_at TEXT NOT NULL,
      status    TEXT    NOT NULL DEFAULT 'pending',
      created_at TEXT   NOT NULL DEFAULT (datetime('now')),
      channel_id TEXT,
      user_id    TEXT
    )
  `);

  // Migrate: add columns if they don't exist (safe for existing DBs)
  const cols = db.pragma('table_info(scheduled_posts)').map(c => c.name);
  if (!cols.includes('channel_id')) {
    db.exec(`ALTER TABLE scheduled_posts ADD COLUMN channel_id TEXT`);
  }
  if (!cols.includes('user_id')) {
    db.exec(`ALTER TABLE scheduled_posts ADD COLUMN user_id TEXT`);
  }

  // Section 2: Check-ins
  db.exec(`
    CREATE TABLE IF NOT EXISTS checkins (
      id         INTEGER PRIMARY KEY AUTOINCREMENT,
      month      TEXT NOT NULL,
      channel_id TEXT NOT NULL,
      message_id TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    )
  `);
  db.exec(`
    CREATE TABLE IF NOT EXISTS checkin_responses (
      id           INTEGER PRIMARY KEY AUTOINCREMENT,
      checkin_id   INTEGER NOT NULL REFERENCES checkins(id),
      user_id      TEXT NOT NULL,
      username     TEXT NOT NULL,
      status       TEXT NOT NULL,
      responded_at TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE(checkin_id, user_id)
    )
  `);

  // Section 3: Tasks
  db.exec(`
    CREATE TABLE IF NOT EXISTS tasks (
      id                  INTEGER PRIMARY KEY AUTOINCREMENT,
      title               TEXT NOT NULL,
      description         TEXT,
      category            TEXT,
      assigned_to         TEXT,
      assigned_username   TEXT,
      created_by          TEXT NOT NULL,
      created_by_username TEXT,
      channel_id          TEXT,
      message_id          TEXT,
      status              TEXT NOT NULL DEFAULT 'open',
      created_at          TEXT NOT NULL DEFAULT (datetime('now')),
      claimed_at          TEXT,
      last_followup_at    TEXT
    )
  `);

  // Per-guild settings (multi-server support)
  db.exec(`
    CREATE TABLE IF NOT EXISTS guild_settings (
      guild_id    TEXT NOT NULL,
      key         TEXT NOT NULL,
      value       TEXT NOT NULL,
      PRIMARY KEY (guild_id, key)
    )
  `);

  // Section 1: Notion projects
  db.exec(`
    CREATE TABLE IF NOT EXISTS projects (
      id              INTEGER PRIMARY KEY AUTOINCREMENT,
      notion_page_id  TEXT NOT NULL UNIQUE,
      title           TEXT NOT NULL,
      status          TEXT,
      session0_date   TEXT,
      stream_date     TEXT,
      assets_complete INTEGER DEFAULT 0,
      last_synced_at  TEXT NOT NULL DEFAULT (datetime('now'))
    )
  `);
  db.exec(`
    CREATE TABLE IF NOT EXISTS project_players (
      id              INTEGER PRIMARY KEY AUTOINCREMENT,
      project_id      INTEGER NOT NULL REFERENCES projects(id),
      name            TEXT NOT NULL,
      discord_user_id TEXT,
      availability    TEXT DEFAULT 'unknown',
      UNIQUE(project_id, name)
    )
  `);

  console.log('Database ready.');
  return db;
}

function getDb() {
  if (!db) throw new Error('DB not initialised — call initDb() first.');
  return db;
}

export function addScheduledPost({ caption, imageUrl, platforms, scheduledAt, channelId, userId }) {
  const stmt = getDb().prepare(`
    INSERT INTO scheduled_posts (caption, image_url, platforms, scheduled_at, channel_id, user_id)
    VALUES (?, ?, ?, ?, ?, ?)
  `);
  return stmt.run(caption, imageUrl ?? null, JSON.stringify(platforms), scheduledAt, channelId ?? null, userId ?? null);
}

export function getPendingPosts() {
  return getDb()
    .prepare(`SELECT * FROM scheduled_posts WHERE status = 'pending' ORDER BY scheduled_at ASC`)
    .all()
    .map(deserialise);
}

export function getDuePosts() {
  return getDb()
    .prepare(`
      SELECT * FROM scheduled_posts
      WHERE status = 'pending' AND scheduled_at <= datetime('now')
      ORDER BY scheduled_at ASC
    `)
    .all()
    .map(deserialise);
}

export function markPostDone(id) {
  getDb().prepare(`UPDATE scheduled_posts SET status = 'done' WHERE id = ?`).run(id);
}

export function markPostFailed(id) {
  getDb().prepare(`UPDATE scheduled_posts SET status = 'failed' WHERE id = ?`).run(id);
}

export function cancelPost(id) {
  const result = getDb()
    .prepare(`UPDATE scheduled_posts SET status = 'cancelled' WHERE id = ? AND status = 'pending'`)
    .run(id);
  return result.changes > 0;
}

function deserialise(row) {
  return { ...row, platforms: JSON.parse(row.platforms) };
}

// --- Section 2: Check-in helpers ---

export function createCheckin({ month, channelId }) {
  const stmt = getDb().prepare(`INSERT INTO checkins (month, channel_id) VALUES (?, ?)`);
  return stmt.run(month, channelId);
}

export function setCheckinMessageId(id, messageId) {
  getDb().prepare(`UPDATE checkins SET message_id = ? WHERE id = ?`).run(messageId, id);
}

export function getCheckinByMonth(month) {
  return getDb().prepare(`SELECT * FROM checkins WHERE month = ? ORDER BY created_at DESC LIMIT 1`).get(month);
}

export function upsertCheckinResponse({ checkinId, userId, username, status }) {
  const stmt = getDb().prepare(`
    INSERT INTO checkin_responses (checkin_id, user_id, username, status)
    VALUES (?, ?, ?, ?)
    ON CONFLICT(checkin_id, user_id) DO UPDATE SET status = excluded.status, username = excluded.username, responded_at = datetime('now')
  `);
  return stmt.run(checkinId, userId, username, status);
}

export function getCheckinResponses(checkinId) {
  return getDb()
    .prepare(`SELECT * FROM checkin_responses WHERE checkin_id = ? ORDER BY responded_at ASC`)
    .all(checkinId);
}

// --- Section 3: Task helpers ---

export function createTask({ title, description, category, createdBy, createdByUsername, channelId }) {
  const stmt = getDb().prepare(`
    INSERT INTO tasks (title, description, category, created_by, created_by_username, channel_id)
    VALUES (?, ?, ?, ?, ?, ?)
  `);
  return stmt.run(title, description ?? null, category ?? null, createdBy, createdByUsername ?? null, channelId ?? null);
}

export function setTaskMessageId(id, messageId) {
  getDb().prepare(`UPDATE tasks SET message_id = ? WHERE id = ?`).run(messageId, id);
}

export function claimTask(id, userId, username) {
  const result = getDb()
    .prepare(`UPDATE tasks SET assigned_to = ?, assigned_username = ?, status = 'claimed', claimed_at = datetime('now') WHERE id = ? AND status = 'open'`)
    .run(userId, username, id);
  return result.changes > 0;
}

export function completeTask(id) {
  const result = getDb()
    .prepare(`UPDATE tasks SET status = 'done' WHERE id = ? AND status IN ('open', 'claimed')`)
    .run(id);
  return result.changes > 0;
}

export function getTaskById(id) {
  return getDb().prepare(`SELECT * FROM tasks WHERE id = ?`).get(id);
}

export function listTasks({ status, category } = {}) {
  let sql = `SELECT * FROM tasks WHERE 1=1`;
  const params = [];
  if (status) { sql += ` AND status = ?`; params.push(status); }
  if (category) { sql += ` AND category = ?`; params.push(category); }
  sql += ` ORDER BY created_at DESC`;
  return getDb().prepare(sql).all(...params);
}

export function getTasksByUser(userId) {
  return getDb()
    .prepare(`SELECT * FROM tasks WHERE assigned_to = ? AND status IN ('open', 'claimed') ORDER BY created_at DESC`)
    .all(userId);
}

export function getTasksDueForFollowup() {
  return getDb()
    .prepare(`
      SELECT * FROM tasks
      WHERE status = 'claimed'
        AND claimed_at <= datetime('now', '-3 days')
        AND (last_followup_at IS NULL OR last_followup_at <= datetime('now', '-3 days'))
    `)
    .all();
}

export function updateTaskFollowup(id) {
  getDb().prepare(`UPDATE tasks SET last_followup_at = datetime('now') WHERE id = ?`).run(id);
}

// --- Section 1: Project helpers ---

export function upsertProject({ notionPageId, title, status, session0Date, streamDate, assetsComplete }) {
  const stmt = getDb().prepare(`
    INSERT INTO projects (notion_page_id, title, status, session0_date, stream_date, assets_complete, last_synced_at)
    VALUES (?, ?, ?, ?, ?, ?, datetime('now'))
    ON CONFLICT(notion_page_id) DO UPDATE SET
      title = excluded.title,
      status = excluded.status,
      session0_date = excluded.session0_date,
      stream_date = excluded.stream_date,
      assets_complete = excluded.assets_complete,
      last_synced_at = datetime('now')
  `);
  return stmt.run(notionPageId, title, status ?? null, session0Date ?? null, streamDate ?? null, assetsComplete ? 1 : 0);
}

export function getProjectByNotionId(notionPageId) {
  return getDb().prepare(`SELECT * FROM projects WHERE notion_page_id = ?`).get(notionPageId);
}

export function getAllProjects(status) {
  if (status) {
    return getDb().prepare(`SELECT * FROM projects WHERE status = ? ORDER BY last_synced_at DESC`).all(status);
  }
  return getDb().prepare(`SELECT * FROM projects ORDER BY last_synced_at DESC`).all();
}

export function getProjectById(id) {
  return getDb().prepare(`SELECT * FROM projects WHERE id = ?`).get(id);
}

export function getProjectsWithUpcomingDates(daysOut) {
  return getDb()
    .prepare(`
      SELECT * FROM projects
      WHERE (session0_date BETWEEN date('now') AND date('now', '+' || ? || ' days'))
         OR (stream_date BETWEEN date('now') AND date('now', '+' || ? || ' days'))
    `)
    .all(daysOut, daysOut);
}

export function getProjectsMissingAssets() {
  return getDb()
    .prepare(`SELECT * FROM projects WHERE assets_complete = 0`)
    .all();
}

export function upsertProjectPlayer({ projectId, name, discordUserId, availability }) {
  const stmt = getDb().prepare(`
    INSERT INTO project_players (project_id, name, discord_user_id, availability)
    VALUES (?, ?, ?, ?)
    ON CONFLICT(project_id, name) DO UPDATE SET
      discord_user_id = COALESCE(excluded.discord_user_id, project_players.discord_user_id),
      availability = COALESCE(excluded.availability, project_players.availability)
  `);
  return stmt.run(projectId, name, discordUserId ?? null, availability ?? 'unknown');
}

export function linkPlayer(projectId, playerName, discordUserId) {
  const result = getDb()
    .prepare(`UPDATE project_players SET discord_user_id = ? WHERE project_id = ? AND name = ?`)
    .run(discordUserId, projectId, playerName);
  return result.changes > 0;
}

export function getProjectPlayers(projectId) {
  return getDb()
    .prepare(`SELECT * FROM project_players WHERE project_id = ? ORDER BY name ASC`)
    .all(projectId);
}

export function getLinkedPlayersForProject(projectId) {
  return getDb()
    .prepare(`SELECT * FROM project_players WHERE project_id = ? AND discord_user_id IS NOT NULL`)
    .all(projectId);
}

// --- Guild settings helpers ---

export function setGuildSetting(guildId, key, value) {
  getDb().prepare(`
    INSERT INTO guild_settings (guild_id, key, value)
    VALUES (?, ?, ?)
    ON CONFLICT(guild_id, key) DO UPDATE SET value = excluded.value
  `).run(guildId, key, value);
}

export function getGuildSetting(guildId, key) {
  const row = getDb()
    .prepare(`SELECT value FROM guild_settings WHERE guild_id = ? AND key = ?`)
    .get(guildId, key);
  return row?.value ?? null;
}

export function getGuildSettings(guildId) {
  const rows = getDb()
    .prepare(`SELECT key, value FROM guild_settings WHERE guild_id = ?`)
    .all(guildId);
  return Object.fromEntries(rows.map(r => [r.key, r.value]));
}

export function getAllGuildsWithSetting(key) {
  return getDb()
    .prepare(`SELECT guild_id, value FROM guild_settings WHERE key = ?`)
    .all(key);
}
