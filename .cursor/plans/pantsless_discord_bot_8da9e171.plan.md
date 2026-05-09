---
name: Pantsless Discord Bot
overview: "Build a Discord bot in Node.js (discord.js) starting with Section 5: Social Media Announcement Automation — allowing announcements to be cross-posted to Bluesky and Instagram from Discord with slash commands and scheduled publishing support."
todos:
  - id: scaffold
    content: "Scaffold project: package.json, folder structure, .env.example, README"
    status: completed
  - id: bot-entry
    content: Create src/index.js (bot login, event handlers) and deploy-commands.js
    status: completed
  - id: modal
    content: Build Caption Modal (ModalBuilder) and preview embed handler with Post Now/Cancel buttons
    status: completed
  - id: announce-cmd
    content: Build /announce slash command wired to modal → preview → publish flow
    status: completed
  - id: bluesky
    content: Build Bluesky publisher in src/publishers/bluesky.js using @atproto/api
    status: completed
  - id: instagram
    content: Build Instagram publisher in src/publishers/instagram.js using Meta Graph API
    status: completed
  - id: db
    content: Set up SQLite queue in src/db.js with better-sqlite3
    status: completed
  - id: schedule-cmd
    content: Build /schedule, /pending, /cancel commands
    status: completed
  - id: scheduler
    content: Build src/scheduler.js with node-cron to process the queue
    status: completed
  - id: gdrive
    content: Add Google Drive image upload helper for passing image assets to Instagram
    status: completed
  - id: gdrive-integration
    content: Wire Google Drive into the publish flow — Discord attachments are uploaded to Drive for public URLs
    status: completed
  - id: admin-pending
    content: Add admin-only permission gate (ManageGuild) to /pending command
    status: completed
  - id: scheduler-notify
    content: Add Discord channel/DM notifications when scheduled posts succeed or fail
    status: completed
isProject: false
---

# Pantsless Discord Bot — Phase 1: Social Media Announcements

## Tech Stack

- **Runtime**: Node.js 20+
- **Discord**: `discord.js` v14 (slash commands, message embeds)
- **Bluesky**: `@atproto/api` (AT Protocol SDK)
- **Instagram**: Meta Graph API via `axios` (requires Business/Creator account + Facebook Page)
- **Scheduling**: `node-cron` for timed posts
- **Storage**: `better-sqlite3` (lightweight local DB for scheduled posts queue)
- **Config**: `dotenv` for credentials

## Project Structure

```
pantsless-bot/
├── src/
│   ├── index.js              # Bot entry point
│   ├── deploy-commands.js    # Register slash commands with Discord
│   ├── commands/
│   │   ├── announce.js       # /announce command
│   │   └── schedule.js       # /schedule command
│   ├── modals/
│   │   └── captionModal.js   # ModalBuilder for caption input
│   ├── handlers/
│   │   └── previewHandler.js # Ephemeral preview embed + Post Now/Cancel buttons
│   ├── publishers/
│   │   ├── bluesky.js        # Bluesky AT Protocol publisher
│   │   └── instagram.js      # Meta Graph API publisher
│   ├── scheduler.js          # Cron job runner for scheduled posts
│   └── db.js                 # SQLite wrapper for scheduled queue
├── .env                      # Secrets (not committed)
├── .env.example              # Template for credentials
├── package.json
└── README.md
```

## Slash Commands

- `/announce [image?] [platforms]` — opens a caption modal, then shows a preview before posting
- `/schedule [image?] [platforms] [datetime]` — same modal + preview flow, but queues for later
- `/pending` — lists all scheduled posts (admin only)
- `/cancel [id]` — cancels a scheduled post

## Caption Modal + Preview Flow

When `/announce` or `/schedule` is triggered, the bot opens a Discord **Modal** (native pop-up form) with:
- **Caption** field — large multi-line text input, no argument length restrictions
- On submit, the bot replies with an **ephemeral preview** (only visible to the sender) showing:
  - A Discord embed per platform (Bluesky, Instagram) with the caption text and image thumbnail
  - A Bluesky character count warning if caption exceeds 300 chars
  - **"Post Now"** and **"Cancel"** buttons
- Nothing is published until "Post Now" is clicked

```
/announce → Modal opens
   └─ User types caption → Submit
         └─ Ephemeral preview embed (Bluesky + Instagram)
               ├─ [Post Now] → publishes to selected platforms
               └─ [Cancel]   → dismisses silently
```

## Data Flow

```mermaid
flowchart TD
    User["Discord User"] -->|"/announce or /schedule"| Bot["Discord Bot\n(discord.js)"]
    Bot -->|"opens"| Modal["Caption Modal\n(discord.js ModalBuilder)"]
    Modal -->|"on submit"| Preview["Ephemeral Preview\n(embed + buttons)"]
    Preview -->|"Post Now clicked"| Publisher["Publisher Layer"]
    Preview -->|"future"| DB["SQLite Queue"]
    DB -->|"node-cron checks every minute"| Scheduler["Scheduler"]
    Scheduler --> Publisher
    Publisher --> Bluesky["Bluesky\n(@atproto/api)"]
    Publisher --> Instagram["Instagram\n(Meta Graph API)"]
    Publisher -->|"image assets"| GDrive["Google Drive\n(already credentialed)"]
```

## Credentials Needed (`.env`)

- `DISCORD_TOKEN` + `DISCORD_CLIENT_ID` + `DISCORD_GUILD_ID`
- `BLUESKY_IDENTIFIER` + `BLUESKY_PASSWORD`
- `INSTAGRAM_ACCESS_TOKEN` + `INSTAGRAM_BUSINESS_ACCOUNT_ID`
- `GOOGLE_DRIVE_CREDENTIALS` (service account JSON path — already have this)

## Instagram Note

Instagram posting via API requires:
1. A Facebook Page linked to an Instagram Business/Creator account
2. A Meta App with `instagram_basic` and `pages_manage_posts` permissions
3. A long-lived Page Access Token

If the token is already available from existing setup, this is straightforward. If not, token generation will be part of the setup step.

## Implementation Order

1. Scaffold project (`package.json`, `.env.example`, folder structure)
2. Bot entry point + slash command registration
3. Caption Modal builder (`src/modals/captionModal.js`)
4. Ephemeral preview embed + confirm/cancel button handler (`src/handlers/previewHandler.js`)
5. `/announce` command wired to modal → preview → publish
6. Bluesky publisher (`src/publishers/bluesky.js`)
7. Instagram publisher (`src/publishers/instagram.js`)
8. SQLite queue + `/schedule` command (same modal/preview flow, stores to DB on confirm)
9. `node-cron` scheduler to process queue
10. `/pending` and `/cancel` management commands
11. Google Drive image upload helper
