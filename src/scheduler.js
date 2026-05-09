import cron from 'node-cron';
import { getDuePosts, markPostDone, markPostFailed } from './db.js';
import { getTasksDueForFollowup, updateTaskFollowup, createCheckin, setCheckinMessageId, getAllGuildsWithSetting } from './db.js';
import { postToBluesky } from './publishers/bluesky.js';
import { postToInstagram } from './publishers/instagram.js';
import { runNotionSync } from './services/notion.js';
import {
  EmbedBuilder,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
} from 'discord.js';

export function startScheduler(client) {
  // Social media: check every minute for due posts
  cron.schedule('* * * * *', async () => {
    const duePosts = getDuePosts();
    for (const post of duePosts) {
      console.log(`[scheduler] Processing post #${post.id} scheduled for ${post.scheduled_at}`);

      const results = [];
      let hasFailure = false;

      for (const platform of post.platforms) {
        try {
          if (platform === 'bluesky') await postToBluesky({ caption: post.caption, imageUrl: post.image_url });
          if (platform === 'instagram') await postToInstagram({ caption: post.caption, imageUrl: post.image_url });
          results.push(`✅ ${platform}`);
        } catch (err) {
          console.error(`[scheduler] Post #${post.id} failed on ${platform}:`, err.message);
          results.push(`❌ ${platform}: ${err.message}`);
          hasFailure = true;
        }
      }

      if (hasFailure) {
        markPostFailed(post.id);
      } else {
        markPostDone(post.id);
      }

      await notifyDiscord(client, post, results, hasFailure);
    }
  });

  // Section 2: Monthly check-in auto-post (1st of every month at 9 AM UTC)
  cron.schedule('0 9 1 * *', async () => {
    console.log('[scheduler] Auto-posting monthly check-ins...');
    const guilds = getAllGuildsWithSetting('checkin_channel');
    for (const { value: channelId } of guilds) {
      try {
        await autoPostCheckin(client, channelId);
      } catch (err) {
        console.error(`[scheduler] Monthly check-in failed for channel ${channelId}:`, err.message);
      }
    }
  });
  console.log('Monthly check-in auto-post enabled (per-guild).');

  // Section 3: Daily task follow-up reminders (9 AM UTC)
  cron.schedule('0 9 * * *', async () => {
    console.log('[scheduler] Checking for task follow-ups...');
    try {
      await sendTaskFollowups(client);
    } catch (err) {
      console.error('[scheduler] Task follow-up failed:', err.message);
    }
  });

  // Section 1: Notion sync every 15 minutes
  if (process.env.NOTION_TOKEN && process.env.NOTION_DATABASE_ID) {
    cron.schedule('*/15 * * * *', async () => {
      await runNotionSync(client);
    });
    console.log('Notion sync enabled (every 15 minutes).');
  }

  console.log('Scheduler started.');
}

async function notifyDiscord(client, post, results, hasFailure) {
  const summary = results.join('\n');
  const preview = post.caption.length > 100 ? post.caption.slice(0, 100) + '…' : post.caption;
  const status = hasFailure ? '⚠️ Scheduled post partially failed' : '📢 Scheduled post published';
  const message = `${status} (post #${post.id})\n${summary}\n\n> ${preview}`;

  if (post.channel_id) {
    try {
      const channel = await client.channels.fetch(post.channel_id);
      if (channel) await channel.send(message);
      return;
    } catch (err) {
      console.error(`[scheduler] Could not send to channel ${post.channel_id}:`, err.message);
    }
  }

  if (post.user_id) {
    try {
      const user = await client.users.fetch(post.user_id);
      if (user) await user.send(message);
    } catch (err) {
      console.error(`[scheduler] Could not DM user ${post.user_id}:`, err.message);
    }
  }
}

async function autoPostCheckin(client, channelId) {
  const channel = await client.channels.fetch(channelId);
  if (!channel) return;

  const now = new Date();
  const month = `${now.getUTCFullYear()}-${String(now.getUTCMonth() + 1).padStart(2, '0')}`;

  const { lastInsertRowid } = createCheckin({ month, channelId });
  const checkinId = Number(lastInsertRowid);

  const embed = new EmbedBuilder()
    .setTitle('Monthly Availability Check-in')
    .setDescription(
      `It's time for the **${month}** availability check-in!\n\n` +
      'Please let us know your current availability by clicking one of the buttons below.'
    )
    .setColor(0x5865f2);

  const row = new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setCustomId(`checkin_available:${checkinId}`)
      .setLabel('Available')
      .setStyle(ButtonStyle.Success),
    new ButtonBuilder()
      .setCustomId(`checkin_limited:${checkinId}`)
      .setLabel('Limited')
      .setStyle(ButtonStyle.Primary),
    new ButtonBuilder()
      .setCustomId(`checkin_unavailable:${checkinId}`)
      .setLabel('Unavailable')
      .setStyle(ButtonStyle.Danger)
  );

  const msg = await channel.send({ embeds: [embed], components: [row] });
  setCheckinMessageId(checkinId, msg.id);
}

async function sendTaskFollowups(client) {
  const tasks = getTasksDueForFollowup();

  for (const task of tasks) {
    if (!task.assigned_to) continue;
    try {
      const user = await client.users.fetch(task.assigned_to);
      if (user) {
        await user.send(
          `**Reminder:** Task #${task.id} "${task.title}" is still open. ` +
          `Run \`/task done ${task.id}\` when it's complete.`
        );
      }
      updateTaskFollowup(task.id);
    } catch (err) {
      console.error(`[scheduler] Could not DM user ${task.assigned_to} for task #${task.id}:`, err.message);
    }
  }
}
