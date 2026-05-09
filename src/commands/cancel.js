import { SlashCommandBuilder } from 'discord.js';
import { cancelPost } from '../db.js';

export default {
  data: new SlashCommandBuilder()
    .setName('cancel')
    .setDescription('Cancel a scheduled post')
    .addIntegerOption(opt =>
      opt
        .setName('id')
        .setDescription('The post ID (from /pending)')
        .setRequired(true)
    ),

  async execute(interaction) {
    const id = interaction.options.getInteger('id');
    const cancelled = cancelPost(id);

    await interaction.reply({
      content: cancelled
        ? `Post #${id} has been cancelled.`
        : `Post #${id} not found or already processed.`,
      ephemeral: true,
    });
  },
};
