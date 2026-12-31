# Putting the live demo online (free)

The website and the API run in one container on [Render](https://render.com), and the database runs on [Neon](https://neon.com). Both have free plans that don't ask for a credit card.

## Try it on your own computer first

```bash
docker compose -f docker-compose.demo.yml up --build
```

Open http://localhost:4300. You should see the yellow "Public demo" notice.

## 1. Database (Neon)

1. Create a project. Choose **Postgres 17** and an EU region (Frankfurt), close to the app.
2. Open the **SQL Editor** and run: `CREATE EXTENSION IF NOT EXISTS vector;`
3. Click **Connect**, turn **Connection pooling** off, and copy the connection string (`postgresql://…`). It contains the password, so keep it private.

## 2. AI key

Create a **separate** Gemini key for the demo, in a Google project **without billing**. Then the demo can never cost money, and you can delete the key without breaking your own setup.

## 3. App (Render)

1. **New → Blueprint**, and choose this repository. Render reads `render.yaml`.
2. Paste the two values it asks for: `ConnectionStrings__Default` (from Neon) and `AI__Chat__ApiKey` (the demo key).
3. Click **Deploy** and wait for `Application started` in the log.

After that, every merge to `main` with green checks goes live by itself.

## What is different in the public demo (`Demo__Public=true`)

| Rule | Why |
|---|---|
| Chats, tickets, refunds and accounts (also accounts that visitors created) are reset at every start, and every 6 hours when nobody is chatting | Visitors share the same demo accounts |
| Help articles can't be changed | Otherwise a visitor could change what the AI tells the next one |
| At most 400 AI calls a day in total | Strangers can't use up the whole free quota |
| A notice on every page | Others may see what a visitor types |

## Known limits of the free plan

- The app sleeps after 15 minutes without visitors, and the next visitor waits about a minute.
- The daily AI count is kept in memory, so it starts again after a restart.
- Two visitors using the same demo customer at the same moment see the same chat.
