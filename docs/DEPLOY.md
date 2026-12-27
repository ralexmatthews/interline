# Online games: running and deploying

One Node process serves the built app, `/api`, `/ws` and `/healthz`. Rooms live in its memory and are saved to Postgres after every change, so a restart or a deploy only drops the connection for a moment. Everyone comes back by themselves.

## On your own network

```sh
pnpm dev:mp
```

This starts the server on port 8788, and Vite, which prints its address on your network. Open that address on the big screen and on the phones. Use it on the big screen too, not `localhost`: the QR code points to whatever address the big screen is on.

Vite runs once per project. To have this next to `pnpm dev`, use `pnpm dev:mp --bypass-lock`.

Rooms are lost when the server stops. To keep them:

```sh
docker compose up -d
DATABASE_URL=postgres://interline:interline@localhost:54330/interline pnpm dev:mp
```

To try the real thing, with the service worker: `pnpm build && pnpm start`, then `http://localhost:8788`.

The tests for Postgres are skipped unless they have a database. They make a schema of their own and remove it.

```sh
TEST_DATABASE_URL=postgres://interline:interline@localhost:54330/interline pnpm test
```

## Railway

There is no `railway.toml` on purpose: new services no longer read one, so all of this is set in the dashboard.

1. Make a project from this GitHub repository.
2. Add a PostgreSQL database to the project.
3. In the app's **Variables**, add `DATABASE_URL` with the value `${{Postgres.DATABASE_URL}}`. `Postgres` is the name of the database service.
4. In the app's **Settings**:

   | Setting             | Value                                                                   |
   | ------------------- | ----------------------------------------------------------------------- |
   | Build command       | `NODE_ENV=development pnpm install --frozen-lockfile && pnpm build`     |
   | Start command       | `node server/index.ts`                                                  |
   | Healthcheck path    | `/healthz`, with a timeout of 120 seconds                               |
   | Restart policy      | On failure, 10 retries                                                  |
   | Replicas            | **1**. Two would each have their own copy of a room.                    |
   | Serverless/sleeping | **Off**. It would end every open connection.                            |
   | Overlap, draining   | 0 and 20 seconds, so the old server has saved before the new one starts |
   | Networking          | Generate a domain, or add your own                                      |

5. If the build picks a version of Node older than 24, add the variable `RAILPACK_NODE_VERSION` with the value `24`.

Then check that `/healthz` on the public address says `ok`, that the log does not say `No DATABASE_URL`, and that a phone on mobile data can join a room.

The database can be shared with another game. The only table is `interline_rooms`, and the server makes it.

## Deploying while a game is on

- Phones and the big screen reconnect, notice the new version and load it by themselves. A route being drawn is kept.
- A change of the map, or of `GameState.version`, ends every open online game. The room then says so, and a new one has to be made. Wait for game night to be over.
