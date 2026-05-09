import { SlashCommandBuilder } from 'discord.js';
import { buildCaptionModal } from '../modals/captionModal.js';
import { extractImageSource } from '../services/imageResolver.js';

const PLATFORMS = ['bluesky', 'instagram'];

export default {
  data: new SlashCommandBuilder()
    .setName('announce')
    .setDescription('Cross-post an announcement to social media')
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
    const platformChoice = interaction.options.getString('platforms') ?? 'all';
    const platforms = platformChoice === 'all' ? PLATFORMS : [platformChoice];

    const imageSource = extractImageSource(interaction);

    interaction.client._announceContext = interaction.client._announceContext ?? new Map();
    interaction.client._announceContext.set(interaction.user.id, { platforms, imageSource });

    const modal = buildCaptionModal('announce_modal', 'Write your announcement');
    await interaction.showModal(modal);
  },
};
