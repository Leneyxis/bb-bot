import {
  EmbedBuilder,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
} from 'discord.js';
import {
  createTask,
  setTaskMessageId,
  claimTask,
  getTaskById,
} from '../db.js';

export function handles(interaction) {
  if (interaction.isModalSubmit() && interaction.customId === 'task_create_modal') return true;
  if (interaction.isButton() && interaction.customId.startsWith('claim_task:')) return true;
  return false;
}

export async function handle(interaction) {
  if (interaction.isModalSubmit()) {
    await handleModalSubmit(interaction);
  } else if (interaction.isButton()) {
    await handleClaim(interaction);
  }
}

async function handleModalSubmit(interaction) {
  const title = interaction.fields.getTextInputValue('task_title');
  const description = interaction.fields.getTextInputValue('task_description') || null;
  const category = interaction.fields.getTextInputValue('task_category') || null;

  const { lastInsertRowid } = createTask({
    title,
    description,
    category,
    createdBy: interaction.user.id,
    createdByUsername: interaction.user.username,
    channelId: interaction.channelId,
  });
  const taskId = Number(lastInsertRowid);

  const embed = buildTaskEmbed({ id: taskId, title, description, category, status: 'open' });

  const row = new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setCustomId(`claim_task:${taskId}`)
      .setLabel('Claim')
      .setStyle(ButtonStyle.Primary)
  );

  const msg = await interaction.reply({ embeds: [embed], components: [row], fetchReply: true });
  setTaskMessageId(taskId, msg.id);
}

async function handleClaim(interaction) {
  const taskId = Number(interaction.customId.split(':')[1]);
  const claimed = claimTask(taskId, interaction.user.id, interaction.user.username);

  if (!claimed) {
    await interaction.reply({ content: 'This task has already been claimed or completed.', ephemeral: true });
    return;
  }

  const task = getTaskById(taskId);
  const embed = buildTaskEmbed(task);

  await interaction.update({ embeds: [embed], components: [] });
}

function buildTaskEmbed(task) {
  const fields = [];
  if (task.category) fields.push({ name: 'Category', value: task.category, inline: true });
  fields.push({ name: 'Status', value: task.status, inline: true });
  if (task.assigned_to) {
    fields.push({ name: 'Assigned to', value: `<@${task.assigned_to}>`, inline: true });
  }

  const colors = { open: 0xfee75c, claimed: 0x5865f2, done: 0x2ecc71 };

  const embed = new EmbedBuilder()
    .setTitle(`Task #${task.id}: ${task.title}`)
    .setColor(colors[task.status] ?? 0x99aab5)
    .addFields(fields);

  if (task.description) embed.setDescription(task.description);

  return embed;
}
