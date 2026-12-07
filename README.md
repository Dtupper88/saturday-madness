# Saturday Madness — Development Build

Saturday Madness is a separate college-football tournament and prediction app. It is not connected to the existing DT Ranks site or database.

## Included in this build

- Responsive React/Vite app shell with Saturday Madness branding.
- Public bracket view loads the latest published tournament, official team field, and game results from Supabase; sample teams remain as a preview fallback before a tournament is published.
- 32-team, four-region, 31-game single-elimination bracket engine.
- Correct Round of 32 pairings (1v8, 4v5, 2v7, 3v6), feeder-based advancement, score correction, and champion/progress logic.
- Email/password account UI and display-name profile editing.
- Participant prediction builder, five-round pick flow, draft/final submission, and championship-score tiebreak input.
- Leaderboard UI for submitted brackets.
- Supabase client/service layer for accounts, teams, games, predictions, and leaderboard.
- Private Admin Center UI for creating seasons, maintaining the team list, assigning the 32-team field, publishing the bracket, setting the prediction deadline, and entering/correcting official scores.
- Database-side admin RPCs with role checks and audit-log writes.
- Ten automated tests for bracket construction, advancement, score correction, prediction scoring, and prediction progression.

## Current limitations — read before deployment

This is still a development build, not a production-verified release. The actual CFB 27 Play Now team list, conference membership, logos, venue rotation, schedules, push notifications, and full season history have not yet been populated. The app has not been tested against a live Supabase project, and the frontend production build has not been verified in this environment because Vite dependencies are not installed here. The included sample bracket in the public preview uses placeholder teams until the database is configured and the admin publishes a real tournament.

The Admin Center only works after the designated account has been promoted to `admin` in the new Supabase project. The public bracket reads the latest published tournament; refresh results to fetch the latest saved scores. Public signups always receive the `participant` role. Never put a Supabase service-role key in the frontend.

## Local development

1. Install Node.js 18 or newer.
2. Extract the project ZIP.
3. Run `npm install`.
4. Copy `.env.example` to `.env` and enter the Saturday Madness Supabase project URL and anon/publishable key.
5. Run `npm test`.
6. Run `npm run dev`.
7. Before deploying, run `npm run build` and resolve any build errors.

## New Supabase project setup

Create a **new, separate Supabase project** for Saturday Madness. Do not reuse the DT Ranks project.

Run these SQL files in this order using the Supabase SQL Editor:

1. `supabase/schema.sql`
2. `supabase/leaderboard.sql`
3. `supabase/admin_functions.sql`

Then create your own account through the app's sign-up panel. After that account exists, promote only that account to administrator in the SQL Editor. Replace the email placeholder with the email used for your account:

```sql
update public.profiles
set role = 'admin'
where id = (
  select id from auth.users
  where email = 'YOUR_ACCOUNT_EMAIL'
);
```

Confirm exactly one profile was updated. Do not share the email or any project secrets in a public place. The role-protection trigger permits this trusted SQL Editor operation; ordinary users cannot change their own role.

## Netlify

Deploy to a **new Netlify site**. Build command: `npm run build`. Publish directory: `dist`.

Set these environment variables in the new Netlify site:

- `VITE_SUPABASE_URL`
- `VITE_SUPABASE_ANON_KEY`

Use only the public anon/publishable key. Never add the service-role key to Netlify's `VITE_` frontend variables. Do not modify the existing DT Ranks Netlify site.

## Tournament administration flow

1. Add the FBS teams that exist in the CFB 27 Play Now setup.
2. Create the season.
3. Assign exactly 10 automatic conference-champion bids and 22 at-large bids.
4. Place eight teams in each of the four regions and assign seeds 1–8 in every region.
5. Save and review the field, then publish the bracket. Publishing generates all 31 games and opens predictions.
6. Set the prediction lock deadline in the Admin Center.
7. Enter official scores after manually playing the matchups in CFB 27 Play Now. Correcting a score recalculates downstream matchups when participants change.

The tournament field, scores, and administrative changes are recorded in Supabase. Admin RPCs verify the signed-in user's database role and write audit-log entries.

## Tests

Run `npm test`. The current suite contains ten passing logic tests. These tests do not replace a live Supabase security review or a full browser/device test.

## Phase 10 additions — scheduling and history

- Admin scheduling controls now let the administrator set a stadium/venue, kickoff date and time, and neutral-site designation for each tournament game.
- Scheduling changes use the `admin_schedule_game` database function, which verifies the administrator role and writes an audit-log entry.
- A public Tournament History panel reads published seasons and displays completed champions, championship-game scores, runner-up, and game completion progress.
- Run the updated `supabase/admin_functions.sql` after the base schema and other SQL files when setting up the new Supabase project.
- All 10 existing Node logic tests pass. SQL and full production frontend build remain unverified against a live Supabase project / installed Vite dependencies.


## Phase 11 additions — account settings and notifications

- Added per-account dark/light appearance preference and category-level notification preferences.
- Added an in-app notification center with unread count and mark-read controls.
- Added `user_settings` with row-level security so participants can only read or change their own settings.
- Tournament notification delivery remains in-app only at this stage. Native phone push requires a VAPID key and trusted push-delivery function; no email notifications are sent.
- The app's theme can also be switched from the header. The saved account preference is applied when the Settings panel loads.

## Branding and installability update

- Added the supplied Saturday Madness logo without redesigning the artwork.
- Added the logo to the app header and generated 192px/512px install icons from the same artwork.
- Added a web app manifest and a basic offline shell service worker for installable PWA behavior.
- The service worker caches the app shell and same-origin build assets; tournament data still requires an internet connection and a configured Supabase project.

## Verification note

The 10 Node logic tests pass. A fresh dependency installation timed out in this environment, so `npm run build` could not be run here. The Supabase SQL has not been executed against a live project, and the PWA install flow has not been device-tested. This ZIP is the updated project source, not a claim of a live deployment.
