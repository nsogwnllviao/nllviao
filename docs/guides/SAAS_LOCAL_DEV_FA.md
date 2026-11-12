# راه‌اندازی محلی لایه SaaS — Data Plane

این راهنما فقط بخش داده‌ی پایه (T10) را پوشش می‌دهد: Postgres، Redis، فایل env و Makefile. API، Web، migrate و seed در تسک‌های بعدی اضافه می‌شوند.

## ۱. پیش‌نیاز

- Docker
- Docker Compose v2 (`docker compose version`)

## ۲. ساخت env

```bash
make env
```

این دستور از روی [`infra/.env.example`](../../infra/.env.example) فایل `infra/.env` را می‌سازد و دو پسورد تصادفی برای Postgres و Redis تولید می‌کند. فایل با mode `600` ساخته می‌شود و به‌دلیل قاعده‌ی gitignore هرگز نباید commit شود. برای بازنویسی آگاهانه:

```bash
FORCE=1 make env
```

## ۳. اعتبارسنجی Compose

```bash
make config
```

در صورت موفقیت خروجی چاپ نمی‌شود و secretها نمایش داده نمی‌شوند.

## ۴. بالا آوردن Data Plane

```bash
make up-data
```

فقط سرویس‌های `postgres` و `redis` بالا می‌آیند و Compose تا healthy شدن آن‌ها صبر می‌کند.

## ۵. سلامت و وضعیت

```bash
make health-data
make ps
```

`make health-data` هم `pg_isready` را روی Postgres و هم `redis-cli ping` با احراز هویت را اجرا می‌کند.

## ۶. لاگ و توقف

```bash
make logs SERVICE=postgres
make logs SERVICE=redis
make down
```

`make down` داده‌ها را حفظ می‌کند.

## ۷. پاک‌سازی کامل (هشدار)

```bash
make down-clean
```

این دستور volumeهای Postgres و Redis را پاک می‌کند و داده‌ها از بین می‌روند. فقط وقتی داده‌ی محلی لازم ندارید از آن استفاده کنید.

## ۸. دسترسی و عدم expose

Postgres و Redis هیچ published port ندارند و از بیرون قابل دسترسی نیستند. برای اجرای دستور داخل سرویس‌ها از Compose استفاده کنید:

```bash
docker compose --env-file infra/.env -f infra/compose.yml exec -T postgres sh
docker compose --env-file infra/.env -f infra/compose.yml exec -T redis sh
```

در T20/T21 برای تست‌های میزبان یک overlay جداگانه با bind محدود به `127.0.0.1` اضافه می‌شود؛ compose فعلی عمداً هیچ portی باز نمی‌کند.

## ۹. دیتابیس تست

دیتابیس `signalo_test` با فایل `infra/postgres/init/01-test-db.sql` ساخته می‌شود. این init فقط زمانی اجرا می‌شود که volume مربوط به Postgres برای اولین بار خالی باشد. نام آن باید با `POSTGRES_TEST_DB` در `infra/.env.example` هم‌خوان بماند. برای ساخت دوباره از volume خالی، ابتدا `make down-clean` و سپس `make up-data`.

## ۱۰. تست‌ها

```bash
make test-python
make test-unit
make test-contract
```

`make test-contract` هم تست‌های قرارداد را اجرا می‌کند و هم `scripts/validate_contracts.py` را.

## ۱۱. مراحل بعدی

auth در T22، Web در T40 و migrate/seed محیط production، backup و integration testهای میزبان در T50 اضافه می‌شوند. این راهنما در همان مراحل تکمیل می‌شود.

## ۱۲. API (T20)

پایه‌ی NestJS در `apps/api` قرار دارد و با npm مدیریت می‌شود:

```bash
npm --prefix apps/api install
npm --prefix apps/api run prisma:generate
npm --prefix apps/api run lint
npm --prefix apps/api run typecheck
npm --prefix apps/api run test
npm --prefix apps/api run test:e2e
npm --prefix apps/api run build
```

تست‌های unit و e2e از mock برای Postgres و Redis استفاده می‌کنند و به سرویس واقعی نیاز ندارند. اجرای واقعی API داخل Compose در T50 انجام می‌شود. مقدارهای `DATABASE_URL` و `REDIS_URL` در این مرحله فقط برای validate شدن env لازم‌اند و در تست‌ها مقدار mock دارند.

## ۱۳. دیتابیس تست (T21)

برای کار با Postgres واقعی روی میزبان، از overlay تست استفاده کنید:

```bash
make test-db-up
make reset-test-db
make migrate-test
make seed-test
make verify-db
make test-db-down
```

overlay در `infra/compose.test.yml` فقط دو پورت loopback باز می‌کند:

- `127.0.0.1:55432` برای Postgres
- `127.0.0.1:56379` برای Redis

Compose اصلی همچنان هیچ published port ندارد و داده‌ی اصلی از بیرون قابل دسترسی نیست. این پورت‌ها با `POSTGRES_TEST_PORT` و `REDIS_TEST_PORT` قابل تغییرند.

`make reset-test-db` تمام schema دیتابیس `signalo_test` را پاک می‌کند و migrationها را از صفر اعمال می‌کند؛ این دستور destructive است و فقط باید روی دیتابیس تست اجرا شود. `make migrate-test` فقط migrationهای اعمال‌نشده را اجرا می‌کند و idempotent است.

`make seed-test` پلن‌های `free` و `pro` را با `INSERT ... ON CONFLICT DO UPDATE` می‌نویسد؛ اجرای دوباره‌ی آن تعداد پلن‌ها را تغییر نمی‌دهد. `make verify-db` جدول‌ها، enumها، partial unique index یک subscription فعال برای هر کاربر، FKها، یکتایی `usage_ledger.job_id` و سهمیه‌های seed را روی دیتابیس تست بررسی می‌کند.

migration و seed محیط production در T50 اضافه می‌شوند. `make test-db-down` کانتینرهای overlay را متوقف می‌کند ولی volumeها را حفظ می‌کند.
