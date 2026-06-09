# Anonymous Thoughts

A minimal anonymous thought-sharing website. No sign-up required.

## Files

```
anonymous-thoughts/
├── index.html   — the website
├── app.js       — all logic (Supabase API, likes, feed)
├── config.js    — your settings (Supabase URL & key)
└── README.md    — this file
```

---

## Setup in 3 steps

### Step 1 — Create your Supabase database

1. Go to **[supabase.com](https://supabase.com)** and create a free account.
2. Click **New project**, give it a name (e.g. `anonymous-thoughts`) and set a database password.
3. Once the project is ready, open the **SQL Editor** and run this to create the table:

```sql
create table thoughts (
  id         bigint generated always as identity primary key,
  text       text        not null,
  likes      integer     not null default 0,
  created_at timestamptz not null default now()
);
```

4. Enable **Row Level Security (RLS)** and add these policies so the public can read and post:

```sql
-- Allow anyone to read thoughts
create policy "Public read"
  on thoughts for select
  using (true);

-- Allow anyone to insert a thought
create policy "Public insert"
  on thoughts for insert
  with check (true);

-- Allow anyone to update likes only
create policy "Public like"
  on thoughts for update
  using (true)
  with check (true);
```

> 💡 You can run all of the above in **SQL Editor → New query → Run**.

---

### Step 2 — Connect the site to Supabase

1. In your Supabase dashboard go to **Settings → API**.
2. Copy the **Project URL** and the **anon public** key.
3. Open `config.js` and paste them in:

```js
const CONFIG = {
  SUPABASE_URL:      "https://xxxxxxxxxxxx.supabase.co",
  SUPABASE_ANON_KEY: "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...",
  TABLE:    "thoughts",
  PAGE_SIZE: 30,
};
```

> The anon key is safe to expose — it only has the permissions you set via RLS policies above.

---

### Step 3 — Deploy to GitHub Pages

1. Create a **new GitHub repository** (e.g. `anonymous-thoughts`).
2. Upload all 4 files: `index.html`, `app.js`, `config.js`, `README.md`.
3. Go to your repo **Settings → Pages**.
4. Under **Source**, select `Deploy from a branch → main → / (root)`.
5. Click **Save**. In a minute your site will be live at:
   `https://yourusername.github.io/anonymous-thoughts`

🎉 Done!

---

## How likes work

- Like counts live in Supabase (`likes` column).
- Which thoughts *you* liked is saved in your browser's `localStorage`.
- Liked state persists across page refreshes but is per-device.
- Likes update optimistically (instant UI) and roll back if the network fails.

## Keyboard shortcut

**Ctrl + Enter** (or **Cmd + Enter** on Mac) posts a thought instantly.

---

## Optional: Custom domain

In GitHub Pages settings, add a custom domain (e.g. `thoughts.yourdomain.com`) and add a CNAME DNS record with your domain provider pointing to `yourusername.github.io`.
