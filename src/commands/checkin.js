import {
  SlashCommandBuilder,
  EmbedBuilder,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  PermissionFlagsBits,
} from 'discord.js';
import {
  createCheckin,
  setCheckinMessageId,
  getCheckinByMonth,
  getCheckinResponses,
} from '../db.js';

function currentMonth() {
  const now = new Date();
  return `${now.getUTCFullYear()}-${String(now.getUTCMonth() + 1).padStart(2, '0')}`;
}

export default {
  data: new SlashCommandBuilder()
    .setName('checkin')
    .setDescription('Monthly team availability check-ins')
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild)
    .addSubcommand(sub =>
      sub
        .setName('send')
        .setDescription('Post an availability check-in to this channel')
    )
    .addSubcommand(sub =>
      sub
        .setName('results')
        .setDescription('View check-in responses for a month')
        .addStringOption(opt =>
          opt
            .setName('month')
            .setDescription('Month to view (YYYY-MM format, defaults to current)')
            .setRequired(false)
        )
    ),

  async execute(interaction) {
    const sub = interaction.options.getSubcommand();

    if (sub === 'send') {
      await handleSend(interaction);
    } else if (sub === 'results') {
      await handleResults(interaction);
    }
  },
};

async function handleSend(interaction) {
  const month = currentMonth();

  const { lastInsertRowid } = createCheckin({ month, channelId: interaction.channelId });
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

  const msg = await interaction.reply({ embeds: [embed], components: [row], fetchReply: true });
  setCheckinMessageId(checkinId, msg.id);
}

async function handleResults(interaction) {
  const month = interaction.options.getString('month') ?? currentMonth();
  const checkin = getCheckinByMonth(month);

  if (!checkin) {
    await interaction.reply({ content: `No check-in found for ${month}.`, ephemeral: true });
    return;
  }

  const responses = getCheckinResponses(checkin.id);

  if (responses.length === 0) {
    await interaction.reply({ content: `No responses yet for ${month}.`, ephemeral: true });
    return;
  }

  const grouped = { available: [], limited: [], unavailable: [] };
  for (const r of responses) {
    const list = grouped[r.status];
    if (list) list.push(`<@${r.user_id}> (${r.username})`);
  }

  const lines = [];
  if (grouped.available.length) lines.push(`**Available:**\n${grouped.available.join('\n')}`);
  if (grouped.limited.length) lines.push(`**Limited:**\n${grouped.limited.join('\n')}`);
  if (grouped.unavailable.length) lines.push(`**Unavailable:**\n${grouped.unavailable.join('\n')}`);

  const embed = new EmbedBuilder()
    .setTitle(`Check-in Results: ${month}`)
    .setDescription(lines.join('\n\n'))
    .setColor(0x5865f2)
    .setFooter({ text: `${responses.length} response(s)` });

  await interaction.reply({ embeds: [embed], ephemeral: true });
}
