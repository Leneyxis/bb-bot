import { sendPreview } from './previewHandler.js';
import { resolveImageUrl } from '../services/imageResolver.js';

const MODAL_IDS = ['announce_modal', 'schedule_modal'];

export function handles(interaction) {
  return interaction.isModalSubmit() && MODAL_IDS.includes(interaction.customId);
}

export async function handle(interaction) {
  const caption = interaction.fields.getTextInputValue('caption');
  const userId = interaction.user.id;

  if (interaction.customId === 'announce_modal') {
    const ctx = interaction.client._announceContext?.get(userId);
    const platforms = ctx?.platforms ?? ['bluesky', 'instagram'];
    const imageSource = ctx?.imageSource ?? null;
    interaction.client._announceContext?.delete(userId);

    await interaction.deferReply({ ephemeral: true });

    let imageUrl;
    try {
      imageUrl = await resolveImageUrl(imageSource);
    } catch (err) {
      await interaction.editReply({ content: `Failed to upload image: ${err.message}` });
      return;
    }

    await sendPreview(interaction, { caption, imageUrl, platforms, scheduledAt: null, deferred: true });
  }

  if (interaction.customId === 'schedule_modal') {
    const ctx = interaction.client._scheduleContext?.get(userId);
    const platforms = ctx?.platforms ?? ['bluesky', 'instagram'];
    const imageSource = ctx?.imageSource ?? null;
    const scheduledAt = ctx?.scheduledAt ?? null;
    interaction.client._scheduleContext?.delete(userId);

    await interaction.deferReply({ ephemeral: true });

    let imageUrl;
    try {
      imageUrl = await resolveImageUrl(imageSource);
    } catch (err) {
      await interaction.editReply({ content: `Failed to upload image: ${err.message}` });
      return;
    }

    await sendPreview(interaction, { caption, imageUrl, platforms, scheduledAt, deferred: true });
  }
}
