import { SlashCommandBuilder } from 'discord.js';
import { buildCaptionModal } from '../modals/captionModal.js';
import { extractImageSource } from '../services/imageResolver.js';

const PLATFORMS = ['bluesky', 'instagram'];

export default {
  data: new SlashCommandBuilder()
    .setName('schedule')
    .setDescription('Schedule an announcement for a future date/time')
    .addStringOption(opt =>
      opt
        .setName('datetime')
        .setDescription('When to post — ISO 8601 format, e.g. 2026-05-01T18:00:00 (UTC)')
        .setRequired(true)
    )
    .addStringOption(opt =>
      opt
        .setName('platforms')
        .setDescription('Platforms to post to (default: all)')
        .setRequired(false)
        .addChoices(
          { name: 'All platforms', value: 'all' },
          { name: 'Bluesky only', value: 'bluesky' },
          { name: 'Instagram only', value: 'instagram' }
        )
    )
    .addAttachmentOption(opt =>
      opt
        .setName('image')
        .setDescription('Image to attach (uploaded to Google Drive for publishing)')
        .setRequired(false)
    )
    .addStringOption(opt =>
      opt
        .setName('image_url')
        .setDescription('Public URL of the image (use instead of file upload)')
        .setRequired(false)
    ),

  async execute(interaction) {
    const datetimeStr = interaction.options.getString('datetime');
    const scheduledAt = new Date(datetimeStr);

    if (isNaN(scheduledAt.getTime())) {
      await interaction.reply({
        content: `Invalid date: \`${datetimeStr}\`. Use ISO 8601 format, e.g. \`2026-05-01T18:00:00\``,
        ephemeral: true,
      });
      return;
    }

    if (scheduledAt <= new Date()) {
      await interaction.reply({
        content: 'Scheduled time must be in the future.',
        ephemeral: true,
      });
      return;
    }

    const platformChoice = interaction.options.getString('platforms') ?? 'all';
    const platforms = platformChoice === 'all' ? PLATFORMS : [platformChoice];

    const imageSource = extractImageSource(interaction);

    interaction.client._scheduleContext = interaction.client._scheduleContext ?? new Map();
    interaction.client._scheduleContext.set(interaction.user.id, { platforms, imageSource, scheduledAt: scheduledAt.toISOString() });

    const modal = buildCaptionModal('schedule_modal', 'Write your scheduled announcement');
    await interaction.showModal(modal);
  },
};
