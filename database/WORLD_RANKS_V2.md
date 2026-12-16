# Additional world boards: 1–5 and 1–100

After the existing `groups.sql` and `community.sql`, apply `world_ranks_v2.sql` in a dedicated Multiply database as an explicitly approved migration. It does not edit any existing rows or objects.

- The classic **1–10** leaderboard keeps calling `world_board`. Do not migrate or reset its entries.
- **1–5** (15 distinct pairs) and **1–100** (5,050) call `world_board_v2(action, board, device?, score?, nickname?)` as the existing anonymous client. The integer `board` is 5 or 100; other sizes are rejected. There is no 1–1000 game mode or leaderboard.
- The RPC supports `list`, `share`, and `remove`. `list` can omit the browser key and never creates a result. Public sharing must be explicitly requested by the player. When sharing or removing, use the existing 64-hex browser key; it is hashed with the board number. Same-device rows have separate public numbers and best times in different boards. Each share publishes only an optional nickname and the score, retains a faster previous best, and refreshes expiry. No geography, account identifiers, network metadata, or audio are stored in the v2 table. The response is `{board,players,me}`, where both player entries and `me` use the classic shape with `country:null`.
- Ranking compares full active milliseconds for the given board and assigns tied records the same place. A 1–100 round reached by expansion includes the completed classic corner and its existing active time; a full fresh 1–100 round is comparable as a friendly self-reported time. Partial boards and the other practice ranges are ineligible. These times are not verified competition records.
- Unchanged results drop from public listings after 90 days and are cleaned up on the next share for that board. Before switching browsers or clearing site data, remove any shared result on each applicable board if desired.
- Until the migration is installed, treat the additional world tabs as unavailable; local play and local comparisons must still work. To roll back, route only the classic board through the existing RPC and revoke execute on both v2 functions from `anon`; leave private records in place pending an explicit retention decision.

Run `tests/world_ranks_v2.sql` and the existing `tests/community.sql` on a disposable PostgreSQL/Supabase database after installing the three migration files in order. Do not run the fixtures in production.

## Separate agent rankings

After v2, apply [the agent migration](20261216091255_world_agents.sql) once. It adds a new private table and an anonymous RPC. Both human routes, their browser keys and their existing records remain in place. The human RPCs and database constraints enforce an inclusive floor of 200 ms times the number of unique pairs. This is 3,000, 11,000 or 1,010,000 ms respectively. The browser also applies that rule before estimating a human rank.

Agent sessions use `world_board_agents(action, board, device?, score?, nickname?)` for all three sizes. The response has the v2 shape. The agent key is `agent:` followed by 64 random hexadecimal digits, rejected by both human routes. The agent route likewise rejects unprefixed human credentials. Each agent board hashes the key in its own namespace and accepts 1–999,999,999 ms. There is no country field on submission. Read, tie, update, capacity, expiry and removal semantics match v2. Times and identities are self-reported. Switching the displayed ranking never changes the run's division.

Run [division checks](../tests/world_agents.sql) only in a disposable installation. To suspend agent access, revoke execution of both `world_board_agents` functions from `anon`. This leaves human access and all stored records unchanged.
