import { SlashCommandBuilder, PermissionFlagsBits, ChannelType } from 'discord.js';
import { setGuildSetting, getGuildSettings } from '../db.js';

const SETTING_KEYS = {
  checkin_channel: 'Channel for monthly availability check-ins',
  projects_channel: 'Channel for project announcements & reminders',
};

export default {
  data: new SlashCommandBuilder()
    .setName('config')
    .setDescription('Configure bot channels for this server')
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild)
    .addSubcommand(sub =>
      sub
        .setName('set')
        .setDescription('Set a channel for a bot feature')
        .addStringOption(opt =>
          opt
            .setName('setting')
            .setDescription('Which setting to configure')
            .setRequired(true)
            .addChoices(
              { name: 'Check-in Channel', value: 'checkin_channel' },
              { name: 'Projects Channel', value: 'projects_channel' }
            )
        )
        .addChannelOption(opt =>
          opt
            .setName('channel')
            .setDescription('The channel to use')
            .setRequired(true)
            .addChannelTypes(ChannelType.GuildText)
        )
    )
    .addSubcommand(sub =>
      sub
        .setName('view')
        .setDescription('View current bot configuration for this server')
    ),

  async execute(interaction) {
    const sub = interaction.options.getSubcommand();

    if (sub === 'set') {
      const key = interaction.options.getString('setting');
      const channel = interaction.options.getChannel('channel');

      setGuildSetting(interaction.guildId, key, channel.id);

      await interaction.reply({
        content: `**${SETTING_KEYS[key]}** set to <#${channel.id}>`,
        ephemeral: true,
      });
    } else if (sub === 'view') {
      const settings = getGuildSettings(interaction.guildId);

      if (Object.keys(settings).length === 0) {
        await interaction.reply({
          content: 'No settings configured yet. Use `/config set` to assign channels.',
          ephemeral: true,
        });
        return;
      }

      const lines = Object.entries(SETTING_KEYS).map(([key, label]) => {
        const val = settings[key];
        return `**${label}:** ${val ? `<#${val}>` : '_not set_'}`;
      });

      await interaction.reply({ content: lines.join('\n'), ephemeral: true });
    }
  },
};
