# Telegram bot

This bot now runs on Cloudflare Workers as a Telegram webhook. The Python version
(`bot.py`, `requirements.txt`, `render.yaml`) is kept only for reference.

Live worker: https://gainers-bot.amorythepoison.workers.dev

## Files

- `worker.js` - the Worker code (module syntax, `export default { fetch }`)
- `bot.py`, `requirements.txt`, `render.yaml` - the old Python/Render version

## How to deploy

1. Create a Worker in the Cloudflare dashboard, and a Workers KV namespace.
2. Bind the KV namespace to the Worker as `STATE`.
3. Add these secrets under Settings -> Variables and secrets (never in the code):
   - `BOT_TOKEN` - the bot token from @BotFather
   - `OWNER_ID` - your own Telegram user id
   - `GROUP_ID` - the group chat id the bot posts to
   - `WEBHOOK_SECRET` - any random 32-character hex string
4. Deploy `worker.js`.
5. Open `https://<your-worker-url>/setup?key=<WEBHOOK_SECRET>` once. It calls getMe,
   sets the webhook to `<your-worker-url>/webhook` with the secret header, and returns
   getWebhookInfo so you can confirm there is no `last_error`.
6. Send `/start` to the bot in Telegram to check it answers.

You can run the same URL again any time to re-arm the webhook after a redeploy.

## Notes

- No secrets are stored in this repo. They live only as Worker secrets.
- The chosen plan is kept in KV for 7 days, so the bot has no database.
- No keep-alive/cron job is needed: Telegram pushes updates to the Worker.
