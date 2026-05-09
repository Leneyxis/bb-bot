import {
  EmbedBuilder,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
} from 'discord.js';
import { postToBluesky } from '../publishers/bluesky.js';
import { postToInstagram } from '../publishers/instagram.js';
import { addScheduledPost } from '../db.js';

const BLUESKY_CHAR_LIMIT = 300;

// In-memory store for pending publish jobs (keyed by interactionId)
const pendingJobs = new Map();

/**
 * Called after a caption modal is submitted.
 * Sends an ephemeral preview with Post Now / Cancel buttons.
 */
export async function sendPreview(interaction, { caption, imageUrl, platforms, scheduledAt, deferred = false }) {
  const embeds = buildPreviewEmbeds(caption, imageUrl, platforms);
  const isScheduled = !!scheduledAt;

  const row = new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setCustomId(`confirm_post:${interaction.id}`)
      .setLabel(isScheduled ? 'Schedule' : 'Post Now')
      .setStyle(ButtonStyle.Success),
    new ButtonBuilder()
      .setCustomId(`cancel_post:${interaction.id}`)
      .setLabel('Cancel')
      .setStyle(ButtonStyle.Secondary)
  );

  pendingJobs.set(interaction.id, { caption, imageUrl, platforms, scheduledAt });

  const payload = {
    content: isScheduled
      ? `**Preview** — will post at <t:${Math.floor(new Date(scheduledAt).getTime() / 1000)}:F>`
      : '**Preview** — confirm to publish now',
    embeds,
    components: [row],
    ephemeral: true,
  };

  if (deferred) {
    await interaction.editReply(payload);
  } else {
    await interaction.reply(payload);
  }
}

function buildPreviewEmbeds(caption, imageUrl, platforms) {
  const embeds = [];

  if (platforms.includes('bluesky')) {
    const overLimit = caption.length > BLUESKY_CHAR_LIMIT;
    const embed = new EmbedBuilder()
      .setTitle('Bluesky Preview')
      .setColor(0x0085ff)
      .setDescription(caption.slice(0, BLUESKY_CHAR_LIMIT) + (overLimit ? '…' : ''))
      .setFooter({
        text: overLimit
          ? `⚠️ Caption is ${caption.length} chars — will be truncated to ${BLUESKY_CHAR_LIMIT}`
          : `${caption.length} / ${BLUESKY_CHAR_LIMIT} chars`,
      });
    if (imageUrl) embed.setThumbnail(imageUrl);
    embeds.push(embed);
  }

  if (platforms.includes('instagram')) {
    const embed = new EmbedBuilder()
      .setTitle('Instagram Preview')
      .setColor(0xe1306c)
      .setDescription(caption)
      .setFooter({ text: `${caption.length} chars` });
    if (imageUrl) embed.setThumbnail(imageUrl);
    embeds.push(embed);
  }

  return embeds;
}

/**
 * Handler interface used by index.js
 */
export function handles(interaction) {
  return (
    interaction.isButton() &&
    (interaction.customId.startsWith('confirm_post:') ||
      interaction.customId.startsWith('cancel_post:'))
  );
}

export async function handle(interaction) {
  const [action, jobId] = interaction.customId.split(':');
  const job = pendingJobs.get(jobId);

  if (!job) {
    await interaction.update({ content: 'This preview has expired.', embeds: [], components: [] });
    return;
  }

  if (action === 'cancel_post') {
    pendingJobs.delete(jobId);
    await interaction.update({ content: 'Cancelled.', embeds: [], components: [] });
    return;
  }

  // confirm_post
  pendingJobs.delete(jobId);
  const { caption, imageUrl, platforms, scheduledAt } = job;

  if (scheduledAt) {
    addScheduledPost({
      caption,
      imageUrl,
      platforms,
      scheduledAt,
      channelId: interaction.channelId,
      userId: interaction.user.id,
    });
    await interaction.update({
      content: `Scheduled for <t:${Math.floor(new Date(scheduledAt).getTime() / 1000)}:F>`,
      embeds: [],
      components: [],
    });
    return;
  }

  await interaction.update({ content: 'Publishing...', embeds: [], components: [] });

  const results = [];
  for (const platform of platforms) {
    try {
      if (platform === 'bluesky') await postToBluesky({ caption, imageUrl });
      if (platform === 'instagram') await postToInstagram({ caption, imageUrl });
      results.push(`✅ ${platform}`);
    } catch (err) {
      console.error(`Failed to post to ${platform}:`, err);
      results.push(`❌ ${platform}: ${err.message}`);
    }
  }

  await interaction.editReply({ content: results.join('\n'), embeds: [], components: [] });
}
