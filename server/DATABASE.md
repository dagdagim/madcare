# The database

MediCare saves everything in PostgreSQL, through [Drizzle](https://orm.drizzle.team).

| File | What it holds |
| --- | --- |
| `src/db/schema.ts` | The tables, links, rules, and the shape of the lists inside a record |
| `drizzle/` | The SQL that builds the tables. The server runs new files here when it starts |
| `src/config/repo.ts` | The only place that reads and writes records |
| `scripts/copy-from-mongo.mjs` | Copies the old MongoDB records |

## Run it on your computer

`npm run dev` without `DATABASE_URL` starts a demo database with example patients. It is lost when the server stops.

To keep records, create an empty PostgreSQL database and put its address in `server/.env` as `DATABASE_URL` (see `.env.example`). Add `SEED_DEMO_DATA=true` if you want the example patients and staff in it. Never do that on a live database, because every demo account has the same known password.

## Change a table

1. Edit `src/db/schema.ts`.
2. Run `npm run db:generate -- --name what_changed`.
3. Read the new SQL file in `drizzle/` and commit both.

## Move from MongoDB

1. Put `MONGODB_URI` (the old database) and `DATABASE_URL` (the new, empty one) in `server/.env`.
2. `npm run build`
3. `npm run db:copy -- --check` reads and checks every record and writes nothing.
   It also counts the patients with blood group O+. The old program wrote O+ when the group was not known, so add `--blood-group-unknown` to the next steps, unless every O+ has been checked (`--blood-group-keep`).
4. `npm run db:copy` copies everything in one step, then reads it back and compares it. If anything fails while copying, nothing is saved.
5. On the day of the switch: stop the old server so nobody can add records, run `npm run db:copy -- --refresh`, then start the new server.

MongoDB is only read. Keep it until the new system has worked for a while.

## Neon, the live database

- Create the project in **AWS US West (Oregon)**, where the server on Render runs. The region cannot be changed later.
- Use the **direct** address, not the pooled one with `-pooler` in its name. The server builds and updates the tables when it starts, and Neon asks for a direct connection for that. One server needs only ten connections.
- In the address, change `sslmode=require` to `sslmode=verify-full`, so the server always checks that it is talking to Neon.
- Set `DATABASE_URL` and `JWT_SECRET` on Render before the new code is pushed. Without them the server stops instead of losing records.
- Every push to `main` deploys both the server and the website at once.

## Test

Start a server with a throwaway database and `SEED_DEMO_DATA=true`, then run `API_URL=http://localhost:5000/api npm test`.

## Accounts and passwords

- An administrator adds staff under Dashboard, Staff. The system makes a temporary password and shows it once. The person must choose their own before anything opens.
- "Account" in the same list gives a new temporary password or closes the account. Both end every sign-in of that person at once. Only the main administrator can do this for administrators.
- After 5 wrong passwords from one place, that place waits 15 minutes.
- On a live server the demo password never works, also not for accounts copied from the old system.

The first administrator of a new database, or one who has lost the password, needs a command on a computer whose `server/.env` holds the right `DATABASE_URL`:

```
npm run build
npm run account -- name@hospital.com "Full Name"    a new main administrator
npm run account -- name@hospital.com                a new temporary password for an existing account
```
