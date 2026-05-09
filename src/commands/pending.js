import { SlashCommandBuilder, EmbedBuilder, PermissionFlagsBits } from 'discord.js';
import { getPendingPosts } from '../db.js';

export default {
  data: new SlashCommandBuilder()
    .setName('pending')
    .setDescription('List all scheduled posts (admin only)')
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild),

  async execute(interaction) {
    const posts = getPendingPosts();

    if (posts.length === 0) {
      await interaction.reply({ content: 'No scheduled posts.', ephemeral: true });
      return;
    }

    const embed = new EmbedBuilder()
      .setTitle('Scheduled Posts')
      .setColor(0x5865f2)
      .setDescription(
        posts
          .map(p => {
            const ts = Math.floor(new Date(p.scheduled_at).getTime() / 1000);
            const preview = p.caption.length > 80 ? p.caption.slice(0, 80) + '…' : p.caption;
            return `**#${p.id}** — <t:${ts}:F>\n${p.platforms.join(', ')} | ${preview}`;
          })
          .join('\n\n')
      );

    await interaction.reply({ embeds: [embed], ephemeral: true });
  },
};
