# LG Daily Stock

Morning stock check for LG local purchasing. Staff record one quantity per part for a supplier and a Bangkok business date. Empty means not entered. Zero is a real count.

## What you can do

- Sign in with a username and password.
- Enter and update stock on the dashboard. Saving again the same day replaces that day and keeps the older save.
- Add and edit suppliers, their parts, and inspector names.
- Admins create accounts, set Staff or Admin, disable an account, and set a password. The Users tab is visible only to an admin.
- Review a date, compare two dates, and open the list of saves.
- Export the current report to Excel or CSV, or print it.

Both roles can open every page. Staff do not see the Users tab. Only an admin can change accounts. There is no copy-from-yesterday action and no stock-change column.

Inspector names can be marked inactive. Inactive names stay off the Updated by list. Deactivating a name does not change days already saved; those days keep the inspector name from that save.

Part number, part name, and section are copied onto the daily row at save time. Editing or deleting a master part does not change days already saved. Ducksung part numbers that repeat across groups stay as separate rows. The section is a heading, not a fifth column.

Columns, in order: No., Part No., Part Name, Stock Qty.

## Supabase

Create a Supabase project, then:

1. Turn **email confirmations** off, turn **public sign-ups** off, and leave OAuth providers off.
2. Run `supabase/migrations/20261213140000_init.sql` in the SQL editor, or `supabase db push` if you use the CLI.
3. Put these in `.env.local` (see `.env.example`). Do not commit them.

```
NEXT_PUBLIC_SUPABASE_URL=
NEXT_PUBLIC_SUPABASE_ANON_KEY=
SUPABASE_SERVICE_ROLE_KEY=
```

The URL and anon key are required to run against hosted data. The service-role key stays on the server. It is used to create and update accounts. It must not be prefixed with `NEXT_PUBLIC_`.

Create the first admin. The script reads the username and password from the environment when it runs:

```
ADMIN_USERNAME=... ADMIN_PASSWORD=... npm run create-admin
```

The password is not an argument and is not stored in the repo. Supabase Auth keeps an internal mailbox of `{username}@users.dailystock.local`. The screens never show that address.

## App

```
npm install
npm run dev
```

`npm test` checks the stock rules, the seed list, and the shared table. `npm run build` typechecks and builds the Next.js app.

Dates are Asia/Bangkok business dates. A save for one date does not change any other date. If someone else saved the same supplier and date after you opened it, the screen asks you to reload.
