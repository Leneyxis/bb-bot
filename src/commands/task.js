import {
  SlashCommandBuilder,
  EmbedBuilder,
  PermissionFlagsBits,
} from 'discord.js';
import { buildTaskModal } from '../modals/taskModal.js';
import { listTasks, getTasksByUser, getTaskById, completeTask } from '../db.js';

export default {
  data: new SlashCommandBuilder()
    .setName('task')
    .setDescription('Project task management')
    .addSubcommand(sub =>
      sub
        .setName('create')
        .setDescription('Create a new task (opens a form)')
    )
    .addSubcommand(sub =>
      sub
        .setName('list')
        .setDescription('List tasks')
        .addStringOption(opt =>
          opt
            .setName('status')
            .setDescription('Filter by status')
            .setRequired(false)
            .addChoices(
              { name: 'Open', value: 'open' },
              { name: 'Claimed', value: 'claimed' },
              { name: 'Done', value: 'done' }
            )
        )
        .addStringOption(opt =>
          opt
            .setName('category')
            .setDescription('Filter by category')
            .setRequired(false)
        )
    )
    .addSubcommand(sub =>
      sub
        .setName('mine')
        .setDescription('Show tasks assigned to you')
    )
    .addSubcommand(sub =>
      sub
        .setName('done')
        .setDescription('Mark a task as complete')
        .addIntegerOption(opt =>
          opt
            .setName('id')
            .setDescription('Task ID')
            .setRequired(true)
        )
    ),

  async execute(interaction) {
    const sub = interaction.options.getSubcommand();

    if (sub === 'create') {
      if (!interaction.memberPermissions.has(PermissionFlagsBits.ManageGuild)) {
        await interaction.reply({ content: 'You need Manage Server permission to create tasks.', ephemeral: true });
        return;
      }
      const modal = buildTaskModal();
      await interaction.showModal(modal);
      return;
    }

    if (sub === 'list') {
      if (!interaction.memberPermissions.has(PermissionFlagsBits.ManageGuild)) {
        await interaction.reply({ content: 'You need Manage Server permission to list all tasks.', ephemeral: true });
        return;
      }
      await handleList(interaction);
      return;
    }

    if (sub === 'mine') {
      await handleMine(interaction);
      return;
    }

    if (sub === 'done') {
      await handleDone(interaction);
    }
  },
};

async function handleList(interaction) {
  const status = interaction.options.getString('status') ?? undefined;
  const category = interaction.options.getString('category') ?? undefined;
  const tasks = listTasks({ status, category });

  if (tasks.length === 0) {
    await interaction.reply({ content: 'No tasks found.', ephemeral: true });
    return;
  }

  const lines = tasks.slice(0, 15).map(t => {
    const assignee = t.assigned_to ? `<@${t.assigned_to}>` : '_unassigned_';
    const cat = t.category ? ` [${t.category}]` : '';
    return `**#${t.id}** ${t.title}${cat}\n${t.status} | ${assignee}`;
  });

  const embed = new EmbedBuilder()
    .setTitle('Tasks')
    .setDescription(lines.join('\n\n'))
    .setColor(0x57f287)
    .setFooter({ text: `Showing ${Math.min(tasks.length, 15)} of ${tasks.length}` });

  await interaction.reply({ embeds: [embed], ephemeral: true });
}

async function handleMine(interaction) {
  const tasks = getTasksByUser(interaction.user.id);

  if (tasks.length === 0) {
    await interaction.reply({ content: 'You have no active tasks.', ephemeral: true });
    return;
  }

  const lines = tasks.map(t => {
    const cat = t.category ? ` [${t.category}]` : '';
    return `**#${t.id}** ${t.title}${cat} — ${t.status}`;
  });

  const embed = new EmbedBuilder()
    .setTitle('Your Tasks')
    .setDescription(lines.join('\n'))
    .setColor(0x57f287);

  await interaction.reply({ embeds: [embed], ephemeral: true });
}

async function handleDone(interaction) {
  const id = interaction.options.getInteger('id');
  const task = getTaskById(id);

  if (!task) {
    await interaction.reply({ content: `Task #${id} not found.`, ephemeral: true });
    return;
  }

  const isAssignee = task.assigned_to === interaction.user.id;
  const isAdmin = interaction.memberPermissions.has(PermissionFlagsBits.ManageGuild);

  if (!isAssignee && !isAdmin) {
    await interaction.reply({ content: 'Only the assignee or an admin can complete this task.', ephemeral: true });
    return;
  }

  const completed = completeTask(id);
  if (!completed) {
    await interaction.reply({ content: `Task #${id} is already done.`, ephemeral: true });
    return;
  }

  await interaction.reply({ content: `Task #${id} "${task.title}" marked as done.`, ephemeral: true });

  if (task.channel_id && task.message_id) {
    try {
      const channel = await interaction.client.channels.fetch(task.channel_id);
      const msg = await channel.messages.fetch(task.message_id);
      const embed = EmbedBuilder.from(msg.embeds[0])
        .setColor(0x2ecc71)
        .setFooter({ text: `Completed by ${interaction.user.username}` });
      await msg.edit({ embeds: [embed], components: [] });
    } catch { /* channel/message may be gone */ }
  }
}
