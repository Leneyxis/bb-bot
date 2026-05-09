import {
  ModalBuilder,
  TextInputBuilder,
  TextInputStyle,
  ActionRowBuilder,
} from 'discord.js';

export function buildTaskModal() {
  const modal = new ModalBuilder()
    .setCustomId('task_create_modal')
    .setTitle('Create a New Task');

  const titleInput = new TextInputBuilder()
    .setCustomId('task_title')
    .setLabel('Title')
    .setStyle(TextInputStyle.Short)
    .setPlaceholder('Brief task title')
    .setRequired(true)
    .setMaxLength(200);

  const descInput = new TextInputBuilder()
    .setCustomId('task_description')
    .setLabel('Description')
    .setStyle(TextInputStyle.Paragraph)
    .setPlaceholder('Detailed description of what needs to be done...')
    .setRequired(false)
    .setMaxLength(1500);

  const catInput = new TextInputBuilder()
    .setCustomId('task_category')
    .setLabel('Category')
    .setStyle(TextInputStyle.Short)
    .setPlaceholder('e.g. Design, Editing, Marketing')
    .setRequired(false)
    .setMaxLength(100);

  modal.addComponents(
    new ActionRowBuilder().addComponents(titleInput),
    new ActionRowBuilder().addComponents(descInput),
    new ActionRowBuilder().addComponents(catInput)
  );

  return modal;
}
