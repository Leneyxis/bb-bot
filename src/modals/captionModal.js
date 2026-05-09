import { ModalBuilder, TextInputBuilder, TextInputStyle, ActionRowBuilder } from 'discord.js';

/**
 * Builds the caption input modal.
 * @param {string} modalId - e.g. 'announce_modal' or 'schedule_modal'
 * @param {string} title
 */
export function buildCaptionModal(modalId, title = 'Write your announcement') {
  const modal = new ModalBuilder()
    .setCustomId(modalId)
    .setTitle(title);

  const captionInput = new TextInputBuilder()
    .setCustomId('caption')
    .setLabel('Caption')
    .setStyle(TextInputStyle.Paragraph)
    .setPlaceholder('Write your announcement caption here...')
    .setRequired(true)
    .setMaxLength(2200);

  modal.addComponents(new ActionRowBuilder().addComponents(captionInput));
  return modal;
}
