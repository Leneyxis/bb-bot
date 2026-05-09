import { upsertCheckinResponse } from '../db.js';

const BUTTON_PREFIX = 'checkin_';
const STATUSES = ['available', 'limited', 'unavailable'];

export function handles(interaction) {
  if (!interaction.isButton()) return false;
  return STATUSES.some(s => interaction.customId.startsWith(`${BUTTON_PREFIX}${s}:`));
}

export async function handle(interaction) {
  const [prefix, checkinId] = interaction.customId.split(':');
  const status = prefix.replace(BUTTON_PREFIX, '');

  upsertCheckinResponse({
    checkinId: Number(checkinId),
    userId: interaction.user.id,
    username: interaction.user.username,
    status,
  });

  const labels = { available: 'Available', limited: 'Limited', unavailable: 'Unavailable' };
  await interaction.reply({
    content: `Your response has been recorded as **${labels[status]}**. You can click again to change it.`,
    ephemeral: true,
  });
}
