import { Client } from '@notionhq/client';
import {
  upsertProject,
  getProjectByNotionId,
  getProjectsWithUpcomingDates,
  getProjectsMissingAssets,
  upsertProjectPlayer,
  getLinkedPlayersForProject,
  getAllGuildsWithSetting,
} from '../db.js';

const PROPERTY_MAP = {
  title: 'Show name',
  status: 'status',
  session0Date: null,       // not in DB yet -- add the property name here when ready
  streamDate: 'Date',
  assets: null,             // not in DB yet -- add the property name here when ready
  players: null,            // not in DB yet -- add the property name here when ready
};

let notion = null;

function getNotion() {
  if (notion) return notion;
  const token = process.env.NOTION_TOKEN;
  if (!token) throw new Error('NOTION_TOKEN is not set in .env');
  notion = new Client({ auth: token });
  return notion;
}

function extractTitle(page) {
  const prop = page.properties[PROPERTY_MAP.title];
  if (!prop) return 'Untitled';
  if (prop.type === 'title') return prop.title.map(t => t.plain_text).join('') || 'Untitled';
  return 'Untitled';
}

function extractSelect(page, key) {
  const mappedName = PROPERTY_MAP[key];
  if (!mappedName) return null;
  const prop = page.properties[mappedName];
  if (!prop) return null;
  if (prop.type === 'select') return prop.select?.name ?? null;
  if (prop.type === 'status') return prop.status?.name ?? null;
  return null;
}

function extractDate(page, key) {
  const mappedName = PROPERTY_MAP[key];
  if (!mappedName) return null;
  const prop = page.properties[mappedName];
  if (!prop || prop.type !== 'date') return null;
  return prop.date?.start ?? null;
}

function extractCheckbox(page, key) {
  const mappedName = PROPERTY_MAP[key];
  if (!mappedName) return false;
  const prop = page.properties[mappedName];
  if (!prop || prop.type !== 'checkbox') return false;
  return prop.checkbox ?? false;
}

function extractPlayers(page) {
  if (!PROPERTY_MAP.players) return [];
  const prop = page.properties[PROPERTY_MAP.players];
  if (!prop) return [];
  if (prop.type === 'multi_select') return prop.multi_select.map(s => s.name);
  if (prop.type === 'rich_text') {
    const text = prop.rich_text.map(t => t.plain_text).join('');
    return text ? text.split(',').map(s => s.trim()).filter(Boolean) : [];
  }
  if (prop.type === 'people') return prop.people.map(p => p.name ?? p.id);
  return [];
}

function normalizeId(id) {
  return id.replace(/-/g, '');
}

export async function syncProjects() {
  const dbId = process.env.NOTION_DATABASE_ID;
  if (!dbId) throw new Error('NOTION_DATABASE_ID is not set in .env');

  const client = getNotion();
  const newProjects = [];
  const normalizedDbId = normalizeId(dbId);

  let hasMore = true;
  let startCursor;

  while (hasMore) {
    const response = await client.search({
      filter: { property: 'object', value: 'page' },
      start_cursor: startCursor,
      page_size: 100,
    });

    for (const page of response.results) {
      const parentDbId = page.parent?.database_id;
      if (!parentDbId || normalizeId(parentDbId) !== normalizedDbId) continue;

      const notionPageId = page.id;
      const existing = getProjectByNotionId(notionPageId);

      const projectData = {
        notionPageId,
        title: extractTitle(page),
        status: extractSelect(page, 'status'),
        session0Date: extractDate(page, 'session0Date'),
        streamDate: extractDate(page, 'streamDate'),
        assetsComplete: extractCheckbox(page, 'assets'),
      };

      upsertProject(projectData);

      if (!existing) {
        newProjects.push(projectData);
      }

      const players = extractPlayers(page);
      const project = getProjectByNotionId(notionPageId);
      for (const name of players) {
        upsertProjectPlayer({ projectId: project.id, name, discordUserId: null, availability: 'unknown' });
      }
    }

    hasMore = response.has_more;
    startCursor = response.next_cursor;
  }

  return newProjects;
}

export async function checkReminders(client) {
  const guilds = getAllGuildsWithSetting('projects_channel');
  if (guilds.length === 0) return;

  const upcoming = getProjectsWithUpcomingDates(7);
  const missingAssets = getProjectsMissingAssets();
  const now = new Date();

  for (const { value: channelId } of guilds) {
    let channel;
    try {
      channel = await client.channels.fetch(channelId);
    } catch {
      console.error(`[notion] Could not fetch projects_channel: ${channelId}`);
      continue;
    }

    for (const project of upcoming) {
      for (const [label, dateStr] of [['Session 0', project.session0_date], ['Stream', project.stream_date]]) {
        if (!dateStr) continue;
        const date = new Date(dateStr);
        const daysAway = Math.ceil((date - now) / (1000 * 60 * 60 * 24));
        if (daysAway < 0 || daysAway > 7) continue;

        const urgency = daysAway <= 1 ? 'URGENT' : 'Upcoming';
        const ts = Math.floor(date.getTime() / 1000);
        await channel.send(
          `**${urgency}: ${label} for "${project.title}"** is <t:${ts}:R> (<t:${ts}:F>)`
        );
      }
    }

    for (const project of missingAssets) {
      const players = getLinkedPlayersForProject(project.id);
      if (players.length === 0) continue;

      const mentions = players.map(p => `<@${p.discord_user_id}>`).join(', ');
      await channel.send(
        `**Missing assets for "${project.title}"** — ${mentions}, please check and submit required deliverables.`
      );
    }
  }
}

/**
 * Update a project's status in Notion.
 */
export async function updateProjectStatus(notionPageId, status) {
  const client = getNotion();
  await client.pages.update({
    page_id: notionPageId,
    properties: {
      [PROPERTY_MAP.status]: { select: { name: status } },
    },
  });
}

/**
 * Update a project's date in Notion.
 */
export async function updateProjectDate(notionPageId, date) {
  const client = getNotion();
  const mappedName = PROPERTY_MAP.streamDate;
  if (!mappedName) throw new Error('streamDate is not mapped in PROPERTY_MAP');
  await client.pages.update({
    page_id: notionPageId,
    properties: {
      [mappedName]: { date: { start: date } },
    },
  });
}

/**
 * Create a new project page in the Notion database.
 */
export async function createNotionProject({ title, status, date }) {
  const dbId = process.env.NOTION_DATABASE_ID;
  if (!dbId) throw new Error('NOTION_DATABASE_ID is not set in .env');

  const client = getNotion();
  const properties = {
    [PROPERTY_MAP.title]: {
      title: [{ text: { content: title } }],
    },
  };

  if (status) {
    properties[PROPERTY_MAP.status] = { select: { name: status } };
  }

  if (date && PROPERTY_MAP.streamDate) {
    properties[PROPERTY_MAP.streamDate] = { date: { start: date } };
  }

  const page = await client.pages.create({
    parent: { database_id: dbId },
    properties,
  });

  return page;
}

export async function runNotionSync(discordClient) {
  try {
    const newProjects = await syncProjects();

    if (newProjects.length > 0) {
      const guilds = getAllGuildsWithSetting('projects_channel');
      for (const { value: channelId } of guilds) {
        try {
          const channel = await discordClient.channels.fetch(channelId);
          for (const p of newProjects) {
            await channel.send(`**New project detected:** ${p.title}`);
          }
        } catch (err) {
          console.error(`[notion] Could not announce to channel ${channelId}:`, err.message);
        }
      }
    }

    await checkReminders(discordClient);
    console.log(`[notion] Sync complete. ${newProjects.length} new project(s).`);
  } catch (err) {
    console.error('[notion] Sync failed:', err.message);
  }
}
