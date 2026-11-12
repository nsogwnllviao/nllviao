COMPOSE ?= docker compose
ENV_FILE ?= infra/.env
COMPOSE_FILE ?= infra/compose.yml
COMPOSE_CMD = $(COMPOSE) --env-file $(ENV_FILE) -f $(COMPOSE_FILE)

# migrate, seed, backup, and test-integration are intentionally added in later
# tasks (T20/T21/T50/T63). This Makefile only covers the T10 data plane.
.PHONY: env check-env config up-data down down-clean ps logs health-data \
	test-python test-unit test-contract test-all

env:
	./scripts/gen-env.sh

check-env:
	@if [ ! -f "$(ENV_FILE)" ]; then \
		echo "error: missing $(ENV_FILE); run 'make env' first" >&2; \
		exit 1; \
	fi

config: check-env
	@$(COMPOSE_CMD) config --quiet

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

test-python:
	python3 -m pytest -q

test-unit:
	python3 -m pytest -q tests/saas/unit

test-contract:
	python3 -m pytest -q tests/saas/contract && python3 scripts/validate_contracts.py

test-all: test-python test-contract
