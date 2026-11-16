COMPOSE ?= docker compose
ENV_FILE ?= infra/.env
COMPOSE_FILE ?= infra/compose.yml
COMPOSE_TEST_FILE ?= infra/compose.test.yml
COMPOSE_CMD = $(COMPOSE) --env-file $(ENV_FILE) -f $(COMPOSE_FILE)
TEST_COMPOSE_CMD = $(COMPOSE) --env-file $(ENV_FILE) -f $(COMPOSE_FILE) -f $(COMPOSE_TEST_FILE)

# Full-stack build/up lives in T50; backup and generic integration tests are
# added later (T63). Test-DB targets below cover T21-T27.
.PHONY: env check-env config build certs up migrate up-data down down-clean ps logs \
	health-data test-python test-unit test-contract test-web test-all \
	test-db-up test-db-down migrate-test reset-test-db seed-test verify-db \
	test-api-auth

env:
	./scripts/gen-env.sh

check-env:
	@if [ ! -f "$(ENV_FILE)" ]; then \
		echo "error: missing $(ENV_FILE); run 'make env' first" >&2; \
		exit 1; \
	fi

config: check-env
	@$(COMPOSE_CMD) config --quiet

build: check-env
	$(COMPOSE_CMD) build

# Generate a local self-signed certificate for nginx. Idempotent: existing
# certificates are kept unless FORCE=1 is set.
certs:
	./scripts/dev-certs.sh

# Build the API image first so the tools-profile migrate service always has
# signalo-api:local available. The seed is idempotent, so re-running is safe.
migrate: check-env
	$(COMPOSE_CMD) build api
	$(COMPOSE_CMD) --profile tools run --rm migrate

# Create certs, migrate/seed, then start the full stack and wait for every
# healthcheck. `make up` works from a fresh checkout without certificates.
up: check-env certs migrate
	$(COMPOSE_CMD) up -d --wait

# Data-plane only: useful for host-side API/web development and DB tests.
up-data: check-env
	@$(COMPOSE_CMD) up -d --wait postgres redis

down: check-env
	@$(COMPOSE_CMD) down --remove-orphans

# Destructive: removes Postgres and Redis volumes as well.
down-clean: check-env
	@$(COMPOSE_CMD) down -v --remove-orphans

ps: check-env
	@$(COMPOSE_CMD) ps

logs: check-env
	@$(COMPOSE_CMD) logs -f --tail=100 $(SERVICE)

health-data: check-env
	@$(COMPOSE_CMD) exec -T postgres sh -c 'pg_isready -U "$$POSTGRES_USER" -d "$$POSTGRES_DB"'
	@$(COMPOSE_CMD) exec -T redis sh -c 'redis-cli --no-auth-warning -a "$$REDIS_PASSWORD" ping'

# Test-only overlay: ports bind to 127.0.0.1 only. Secrets are never printed.
test-db-up: check-env
	@$(TEST_COMPOSE_CMD) up -d --wait postgres redis

test-db-down: check-env
	@$(TEST_COMPOSE_CMD) down --remove-orphans

migrate-test: check-env
	@set -eu; set -a; . "$(ENV_FILE)"; set +a; \
	export DATABASE_URL="postgresql://$${POSTGRES_USER}:$${POSTGRES_PASSWORD}@127.0.0.1:$${POSTGRES_TEST_PORT:-55432}/$${POSTGRES_TEST_DB:-signalo_test}?schema=public"; \
	npm --prefix apps/api run prisma:migrate:deploy

# Destructive: only for the disposable test database.
reset-test-db: check-env
	@set -eu; set -a; . "$(ENV_FILE)"; set +a; \
	export DATABASE_URL="postgresql://$${POSTGRES_USER}:$${POSTGRES_PASSWORD}@127.0.0.1:$${POSTGRES_TEST_PORT:-55432}/$${POSTGRES_TEST_DB:-signalo_test}?schema=public"; \
	npm --prefix apps/api run prisma:migrate:reset

seed-test: check-env
	@set -eu; set -a; . "$(ENV_FILE)"; set +a; \
	export DATABASE_URL="postgresql://$${POSTGRES_USER}:$${POSTGRES_PASSWORD}@127.0.0.1:$${POSTGRES_TEST_PORT:-55432}/$${POSTGRES_TEST_DB:-signalo_test}?schema=public"; \
	npm --prefix apps/api run prisma:seed

verify-db: check-env
	@./scripts/verify-saas-db.sh

# Requires `make test-db-up` and `make migrate-test` first. The seed is
# idempotent and mandatory because registration needs the `free` plan. This
# target runs auth, subscriptions, metering, jobs, jobs-outbox, jobs-timeout,
# and results DB e2e tests against real Postgres/Redis. Secrets are sourced from
# infra/.env and never printed.
test-api-auth: check-env seed-test
	@set -eu; set -a; . "$(ENV_FILE)"; set +a; \
	export AUTH_TEST_DATABASE_URL="postgresql://$${POSTGRES_USER}:$${POSTGRES_PASSWORD}@127.0.0.1:$${POSTGRES_TEST_PORT:-55432}/$${POSTGRES_TEST_DB:-signalo_test}?schema=public"; \
	export AUTH_TEST_REDIS_URL="redis://:$${REDIS_PASSWORD}@127.0.0.1:$${REDIS_TEST_PORT:-56379}/15"; \
	npm --prefix apps/api run test:e2e:auth

test-python:
	python3 -m pytest -q

test-unit:
	python3 -m pytest -q tests/saas/unit

test-contract:
	python3 -m pytest -q tests/saas/contract && python3 scripts/validate_contracts.py

# Frontend quality gate (T46): lint, typecheck, tests, standalone build.
test-web:
	npm --prefix apps/web run verify
	test -f apps/web/.next/standalone/server.js

test-all: test-python test-contract test-web
