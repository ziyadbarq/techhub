# Switchboard operations for TechHub

## Local workspace

The TechHub workspace groups the user-managed local server and links the
development, production, and on-demand local uptime checks. Its Switchboard
service IDs are:

| Service | ID | Ownership |
| --- | --- | --- |
| Local application | `techhub-local` | User-managed or controlled via `scripts/dev/switchboard-local-app.sh` |
| PostgreSQL | `postgres` | Shared Postgres.app instance, start/stop controls |
| Redis | `techhub-redis` | Shared local instance, start/stop controls |
| Queue worker | `techhub-worker` | On-demand user LaunchAgent, start/stop controls |

To let Switchboard start, stop, restart, or rebuild the local production build (`next start` via `scripts/deploy/start-server.js --skip-worker`), point `techhub-local` actions at `scripts/dev/switchboard-local-app.sh` with args `["start"]`, `["stop"]`, `["restart"]`, and `["rebuild"]` (for the `update` action, which runs `npm run build:fast` then restarts; logs to `local/logs/web.log`).

The PostgreSQL probe
uses Postgres.app 17's `pg_isready`; update the probes and controls if the
Postgres.app major version or data directory changes. Redis is checked with
`redis-cli -e ping`. Use application readiness to verify the configured
TechHub connection strings.

The local server is on demand. Its scheduled uptime monitors are disabled to
avoid alerts when it is intentionally stopped; the service's liveness and
readiness checks remain available. Never start the development server from an
automation: it is managed by the user.

## Health and triage

- `/api/health` is liveness; `/api/health?mode=ready` checks core readiness.
- `/api/system-health` covers optional components and the maintenance worker.
  Anonymous callers receive only the overall `status`; component details
  require the `USERS_MANAGE` permission. A `degraded` response can still have
  HTTP 200; inspect the `status` field as well as the HTTP status.
- Open `/setup` or the authenticated system health page to identify a failing
  component. Run `npm run worker:health` to inspect queue and worker status.
  The command reports diagnostics but a successful exit does not guarantee a
  worker is connected.
- Starting a worker can run scheduled jobs and integrations. Review its
  configuration and obtain authorization before starting one.

Development and production have enabled liveness, core-readiness, and
full-system monitors. Full-system monitoring intentionally alerts on
`degraded`, including a missing worker. Tune notification routing and intervals
with the service owner.

## Production and alerting

Production uses `https://techhub.prod.barq.com` and development uses
`https://techhub.dev.barq.com`. Access can depend on VPN or network filtering.
Do not treat a redirect to a filter or login page as a successful health check.
Verify both alert and recovery delivery through the configured notification
channel. Healthy endpoints do not establish which version is deployed.

For notification links, verify the runtime Spring Cloud Config profile and send
a test email. See [Spring Cloud Config](../infrastructure/SPRING_CLOUD_CONFIG.md)
and [Kubernetes Operations](../deployment/KUBERNETES_OPERATIONS.md).

## Stack operations

The `techhub-local-stack` stack starts PostgreSQL, Redis, and then the worker;
it aborts on failure and requires risk confirmation. It does not include the
user-managed application server. Preview stack operations in Switchboard before
confirming them. Already-running shared services are reused and may be retained
on stop when Switchboard cannot establish ownership; do not assume stopping the
stack stops every member.

If the stop review says **external or unverifiable ownership**, Switchboard
will retain that service rather than stop it. To stop the shared dependencies
intentionally, use each service's **Stop** action in reverse order: worker,
Redis, then PostgreSQL. Review and approve each action. Then start the stack
and inspect a subsequent stop review; do not assume Switchboard can verify
ownership merely because it started a service.

The local worker uses the user LaunchAgent
`~/Library/LaunchAgents/com.techhub.switchboard.worker.plist`, the project
`.env.local`, and an absolute Node path. It does not start automatically at
login. Update the agent and Switchboard commands when the checkout, Node, or
Switchboard installation moves. The process probe is not a queue-connectivity
check; verify worker connections with `npm run worker:health` and the local
full-system health status. Starting the worker can execute queued and scheduled
jobs, integrations, and emails.

PostgreSQL stop uses fast shutdown, disconnecting clients of the shared
database. Redis stop issues `SHUTDOWN SAVE`, which writes or replaces Redis's
configured snapshot before stopping and disconnects all clients. The current
Redis configuration stores `dump.rdb` in the project root and does not
periodically persist data; the snapshot is ignored by Git but may contain
sensitive data. This snapshot protects a successful controlled shutdown, not
an unexpected crash. Check available disk space and the Redis configuration
before stopping, and use an appropriate backup policy for data that matters.

## Metrics

Queue statistics endpoints are access-restricted and are not suitable as
unauthenticated Switchboard numeric sources. Add dashboards only after a
supported, authorized metrics source is available; do not expose credentials in
monitor URLs or configuration.
