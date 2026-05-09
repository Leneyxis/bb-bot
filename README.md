# Pantsless Bot

Discord bot for social media announcement automation, team management, and workflow automation.

## Setup

1. Copy `.env.example` to `.env` and fill in your credentials
2. Place your Google service account JSON at the path set in `GOOGLE_DRIVE_CREDENTIALS`
3. Install dependencies:
   ```
   npm install
   ```
4. Register slash commands with Discord:
   ```
   npm run deploy
   ```
5. Start the bot:
   ```
   npm start
   ```

## Multi-Server Support

This bot works across multiple Discord servers. Each server admin configures their own channels using the `/config` command — no hardcoded IDs needed.

## Commands

### Server Configuration

| Command | Description |
|---|---|
| `/config set` | Set a channel for a bot feature (check-ins, projects) |
| `/config view` | View current bot configuration for this server |

Run `/config set` in each server to tell the bot where to post check-ins and project announcements.

### Social Media Announcements (Section 5)

| Command | Description |
|---|---|
| `/announce` | Cross-post an announcement to selected platforms |
| `/schedule` | Schedule an announcement for a future date/time |
| `/pending` | List all scheduled posts (admin only) |
| `/cancel <id>` | Cancel a scheduled post |

Both `/announce` and `/schedule` support two ways to attach an image:
- **`image`** (attachment) — Drag-and-drop a file. Uploaded to Google Drive automatically.
- **`image_url`** (string) — Provide a public URL directly.

### Monthly Team Availability Check-ins (Section 2)

| Command | Description |
|---|---|
| `/checkin send` | Post an availability check-in to the current channel (admin only) |
| `/checkin results [month]` | View responses for a month (admin only) |

Team members respond by clicking Available / Limited / Unavailable buttons. Responses can be updated by clicking a different button. A check-in is auto-posted on the 1st of every month in every server that has a check-in channel configured via `/config set`.

### Project Task Allotment (Section 3)

| Command | Description |
|---|---|
| `/task create` | Open a form to create a new task (admin only) |
| `/task list [status] [category]` | List tasks, optionally filtered (admin only) |
| `/task mine` | Show tasks assigned to you |
| `/task done <id>` | Mark a task as complete (assignee or admin) |

Tasks are posted to the channel with a "Claim" button. Team members click Claim to take ownership. The bot sends DM reminders for tasks not completed within 3 days.

### Project Management + Notion Sync (Section 1)

| Command | Description |
|---|---|
| `/project sync` | Manually sync projects from Notion (admin only) |
| `/project list [status]` | List tracked projects (admin only) |
| `/project info <id>` | Show project details, players, and dates (admin only) |
| `/project link-player <project_id> <player_name> <discord_user>` | Link a Notion player to a Discord user (admin only) |

Projects are synced from a Notion database every 15 minutes (if `NOTION_TOKEN` and `NOTION_DATABASE_ID` are set). The bot announces new projects and sends reminders in every server that has a projects channel configured via `/config set`.

Edit the property mapping in `src/services/notion.js` to match your Notion database field names.

## Credentials

### Discord
- Create an app at https://discord.com/developers/applications
- Enable `bot` and `applications.commands` scopes
- Enable `Message Content Intent` under Privileged Gateway Intents

### Bluesky
- Use your Bluesky handle and an App Password (not your main password)
- Generate at: Settings > Privacy and Security > App Passwords

### Instagram
- Requires a Facebook Page linked to an Instagram Business/Creator account
- Create a Meta App at https://developers.facebook.com
- Required permissions: `instagram_basic`, `pages_manage_posts`, `pages_read_engagement`
- Generate a long-lived Page Access Token

### Google Drive
- Create a service account at https://console.cloud.google.com
- Enable the Drive API
- Download the service account JSON and place it at the path in `.env`
- Share your target Drive folder with the service account email

### Notion
- Create an internal integration at https://www.notion.so/my-integrations
- Share your project database with the integration
- Set `NOTION_TOKEN` and `NOTION_DATABASE_ID` in `.env`
