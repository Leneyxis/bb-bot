import {
  SlashCommandBuilder,
  EmbedBuilder,
  PermissionFlagsBits,
} from 'discord.js';
import {
  getAllProjects,
  getProjectById,
  getProjectPlayers,
  linkPlayer,
  upsertProject,
} from '../db.js';
import { runNotionSync, updateProjectStatus, updateProjectDate, createNotionProject, syncProjects } from '../services/notion.js';

export default {
  data: new SlashCommandBuilder()
    .setName('project')
    .setDescription('Project management and Notion sync')
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild)
    .addSubcommand(sub =>
      sub
        .setName('sync')
        .setDescription('Manually sync projects from Notion')
    )
    .addSubcommand(sub =>
      sub
        .setName('list')
        .setDescription('List tracked projects')
        .addStringOption(opt =>
          opt
            .setName('status')
            .setDescription('Filter by project status')
            .setRequired(false)
        )
    )
    .addSubcommand(sub =>
      sub
        .setName('info')
        .setDescription('Show details for a project')
        .addIntegerOption(opt =>
          opt
            .setName('id')
            .setDescription('Project ID')
            .setRequired(true)
        )
    )
    .addSubcommand(sub =>
      sub
        .setName('update')
        .setDescription('Update a project in Notion')
        .addIntegerOption(opt =>
          opt
            .setName('id')
            .setDescription('Project ID')
            .setRequired(true)
        )
        .addStringOption(opt =>
          opt
            .setName('status')
            .setDescription('New status')
            .setRequired(false)
            .addChoices(
              { name: 'running', value: 'running' },
              { name: 'on deck', value: 'on deck' },
              { name: 'finished', value: 'finished' },
              { name: 'on hold', value: 'on hold' },
              { name: 'occasional', value: 'occasional' }
            )
        )
        .addStringOption(opt =>
          opt
            .setName('date')
            .setDescription('New date (YYYY-MM-DD or ISO 8601)')
            .setRequired(false)
        )
    )
    .addSubcommand(sub =>
      sub
        .setName('create')
        .setDescription('Create a new project in Notion')
        .addStringOption(opt =>
          opt
            .setName('title')
            .setDescription('Project/show name')
            .setRequired(true)
        )
        .addStringOption(opt =>
          opt
            .setName('status')
            .setDescription('Initial status')
            .setRequired(false)
            .addChoices(
              { name: 'running', value: 'running' },
              { name: 'on deck', value: 'on deck' },
              { name: 'finished', value: 'finished' },
              { name: 'on hold', value: 'on hold' },
              { name: 'occasional', value: 'occasional' }
            )
        )
        .addStringOption(opt =>
          opt
            .setName('date')
            .setDescription('Date (YYYY-MM-DD or ISO 8601)')
            .setRequired(false)
        )
    )
    .addSubcommand(sub =>
      sub
        .setName('link-player')
        .setDescription('Link a Notion player name to a Discord user')
        .addIntegerOption(opt =>
          opt
            .setName('project_id')
            .setDescription('Project ID')
            .setRequired(true)
        )
        .addStringOption(opt =>
          opt
            .setName('player_name')
            .setDescription('Player name as it appears in Notion')
            .setRequired(true)
        )
        .addUserOption(opt =>
          opt
            .setName('discord_user')
            .setDescription('Discord user to link')
            .setRequired(true)
        )
    ),

  async execute(interaction) {
    const sub = interaction.options.getSubcommand();

    if (sub === 'sync') {
      await handleSync(interaction);
    } else if (sub === 'list') {
      await handleList(interaction);
    } else if (sub === 'info') {
      await handleInfo(interaction);
    } else if (sub === 'update') {
      await handleUpdate(interaction);
    } else if (sub === 'create') {
      await handleCreate(interaction);
    } else if (sub === 'link-player') {
      await handleLinkPlayer(interaction);
    }
  },
};

async function handleSync(interaction) {
  await interaction.deferReply({ ephemeral: true });

  try {
    await runNotionSync(interaction.client);
    await interaction.editReply('Notion sync complete.');
  } catch (err) {
    await interaction.editReply(`Sync failed: ${err.message}`);
  }
}

async function handleList(interaction) {
  const statusFilter = interaction.options.getString('status') ?? undefined;
  const projects = getAllProjects(statusFilter);

  if (projects.length === 0) {
    await interaction.reply({ content: 'No projects found.', ephemeral: true });
    return;
  }

  const lines = projects.slice(0, 15).map(p => {
    const status = p.status ?? 'unknown';
    const s0 = p.session0_date ? `S0: ${p.session0_date}` : '';
    const stream = p.stream_date ? `Stream: ${p.stream_date}` : '';
    const dates = [s0, stream].filter(Boolean).join(' | ');
    return `**#${p.id}** ${p.title} — ${status}${dates ? `\n${dates}` : ''}`;
  });

  const embed = new EmbedBuilder()
    .setTitle('Projects')
    .setDescription(lines.join('\n\n'))
    .setColor(0xe67e22)
    .setFooter({ text: `Showing ${Math.min(projects.length, 15)} of ${projects.length}` });

  await interaction.reply({ embeds: [embed], ephemeral: true });
}

async function handleInfo(interaction) {
  const id = interaction.options.getInteger('id');
  const project = getProjectById(id);

  if (!project) {
    await interaction.reply({ content: `Project #${id} not found.`, ephemeral: true });
    return;
  }

  const players = getProjectPlayers(id);

  const fields = [
    { name: 'Status', value: project.status ?? 'unknown', inline: true },
    { name: 'Assets', value: project.assets_complete ? 'Complete' : 'Missing', inline: true },
  ];

  if (project.session0_date) {
    const ts = Math.floor(new Date(project.session0_date).getTime() / 1000);
    fields.push({ name: 'Session 0', value: `<t:${ts}:F>`, inline: true });
  }
  if (project.stream_date) {
    const ts = Math.floor(new Date(project.stream_date).getTime() / 1000);
    fields.push({ name: 'Stream Date', value: `<t:${ts}:F>`, inline: true });
  }

  if (players.length > 0) {
    const playerLines = players.map(p => {
      const linked = p.discord_user_id ? ` (<@${p.discord_user_id}>)` : '';
      return `${p.name}${linked} — ${p.availability}`;
    });
    fields.push({ name: 'Players', value: playerLines.join('\n') });
  }

  const embed = new EmbedBuilder()
    .setTitle(`Project #${project.id}: ${project.title}`)
    .setColor(0xe67e22)
    .addFields(fields)
    .setFooter({ text: `Last synced: ${project.last_synced_at}` });

  await interaction.reply({ embeds: [embed], ephemeral: true });
}

async function handleUpdate(interaction) {
  const id = interaction.options.getInteger('id');
  const newStatus = interaction.options.getString('status');
  const newDate = interaction.options.getString('date');

  if (!newStatus && !newDate) {
    await interaction.reply({ content: 'Provide at least one field to update (`status` or `date`).', ephemeral: true });
    return;
  }

  const project = getProjectById(id);
  if (!project) {
    await interaction.reply({ content: `Project #${id} not found. Run \`/project sync\` first.`, ephemeral: true });
    return;
  }

  await interaction.deferReply({ ephemeral: true });

  try {
    const updates = [];

    if (newStatus) {
      await updateProjectStatus(project.notion_page_id, newStatus);
      updates.push(`status -> **${newStatus}**`);
    }

    if (newDate) {
      await updateProjectDate(project.notion_page_id, newDate);
      updates.push(`date -> **${newDate}**`);
    }

    await syncProjects();
    await interaction.editReply(`Updated project #${id} "${project.title}":\n${updates.join('\n')}`);
  } catch (err) {
    await interaction.editReply(`Failed to update: ${err.message}`);
  }
}

async function handleCreate(interaction) {
  const title = interaction.options.getString('title');
  const status = interaction.options.getString('status');
  const date = interaction.options.getString('date');

  await interaction.deferReply({ ephemeral: true });

  try {
    const page = await createNotionProject({ title, status, date });

    upsertProject({
      notionPageId: page.id,
      title,
      status: status ?? null,
      session0Date: null,
      streamDate: date ?? null,
      assetsComplete: false,
    });

    await interaction.editReply(`Created project **"${title}"** in Notion.`);
  } catch (err) {
    await interaction.editReply(`Failed to create project: ${err.message}`);
  }
}

async function handleLinkPlayer(interaction) {
  const projectId = interaction.options.getInteger('project_id');
  const playerName = interaction.options.getString('player_name');
  const discordUser = interaction.options.getUser('discord_user');

  const linked = linkPlayer(projectId, playerName, discordUser.id);

  if (linked) {
    await interaction.reply({
      content: `Linked **${playerName}** to ${discordUser} for project #${projectId}.`,
      ephemeral: true,
    });
  } else {
    await interaction.reply({
      content: `Could not find player "${playerName}" in project #${projectId}. Run \`/project sync\` first.`,
      ephemeral: true,
    });
  }
}
