import 'dotenv/config';
import { Client, GatewayIntentBits, Collection } from 'discord.js';
import { readdirSync } from 'fs';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';
import { initDb } from './db.js';
import { startScheduler } from './scheduler.js';

const __dirname = dirname(fileURLToPath(import.meta.url));

const client = new Client({ intents: [GatewayIntentBits.Guilds] });
client.commands = new Collection();

// Load all command files
const commandFiles = readdirSync(join(__dirname, 'commands')).filter(f => f.endsWith('.js'));
for (const file of commandFiles) {
  const { default: command } = await import(`./commands/${file}`);
  client.commands.set(command.data.name, command);
}

// Load all interaction handler files
const handlerFiles = readdirSync(join(__dirname, 'handlers')).filter(f => f.endsWith('.js'));
const handlers = [];
for (const file of handlerFiles) {
  const handler = await import(`./handlers/${file}`);
  handlers.push(handler);
}

client.once('ready', () => {
  console.log(`Logged in as ${client.user.tag}`);
  initDb();
  startScheduler(client);
});

client.on('interactionCreate', async interaction => {
  // Slash commands
  if (interaction.isChatInputCommand()) {
    const command = client.commands.get(interaction.commandName);
    if (!command) return;
    try {
      await command.execute(interaction, client);
    } catch (err) {
      console.error(err);
      const msg = { content: 'Something went wrong running that command.', ephemeral: true };
      if (interaction.replied || interaction.deferred) {
        await interaction.followUp(msg);
      } else {
        await interaction.reply(msg);
      }
    }
    return;
  }

  // Modals and buttons — delegate to handlers
  for (const handler of handlers) {
    if (handler.handles(interaction)) {
      try {
        await handler.handle(interaction, client);
      } catch (err) {
        console.error(err);
      }
      return;
    }
  }
});

client.login(process.env.DISCORD_TOKEN);
