# راهنمای docs

- [`STRUCTURE.md`](STRUCTURE.md) — نقشه ساختار پروژه، مسئولیت ماژول‌ها و مسیرهای بحرانی اجرا
- [`plans/`](plans/) — برنامه‌های اجرایی و تسک‌های پروژه؛ شروع از [`SAAS_LAYER_TASKS_FA.md`](plans/SAAS_LAYER_TASKS_FA.md)
- [`guides/`](guides/) — راهنماهای تحلیلی و فنی (تایم‌فریم‌ها، موتور تریدینگ، یافته‌های تحقیق، داک فنی فارسی)
- [`reports/`](reports/) — گزارش‌های فارسی دوره‌های توسعه (فیکس‌ها، بازبینی‌ها، مقایسه‌ها)
- [`diagrams/`](diagrams/) — دیاگرام معماری، DFD سطح ۱ و UML کلاس‌ها (سورس `.mmd` + رندر `.png`)

## لایه SaaS

- [`plans/SAAS_LAYER_TASKS_FA.md`](plans/SAAS_LAYER_TASKS_FA.md) — تنها منبع دامنه، ترتیب، اولویت و معیار پذیرش تسک‌های SaaS
- [`guides/SAAS_LOCAL_DEV_FA.md`](guides/SAAS_LOCAL_DEV_FA.md) — راه‌اندازی محلی data plane، API، وب، Compose، nginx/TLS و E2E
- [`guides/SAAS_API_FA.md`](guides/SAAS_API_FA.md) — راهنمای مصرف‌کننده API، فعال‌سازی OpenAPI/Swagger، auth schemeها، مثال درخواست/پاسخ، envelope خطا و drift با `contracts/v1`
- [`guides/SAAS_OPERATIONS_FA.md`](guides/SAAS_OPERATIONS_FA.md) — runbook عملیاتی deploy، migrate، backup/restore، صف/DLQ، retry/timeout، log، rotate secret و incident
- [`guides/SAAS_CI_FA.md`](guides/SAAS_CI_FA.md) — workflow CI، jobها، cache/artifact، secret scan، check `ci-success` و راهنمای branch protection/محدودیت remote
- [`reports/SAAS_LAYER_REPORT_FA.md`](reports/SAAS_LAYER_REPORT_FA.md) — گزارش پذیرش MVP لایه SaaS، نتایج gate‌ها، چک‌لیست و محدودیت‌ها
- [`reports/SAAS_SECURITY_REVIEW_FA.md`](reports/SAAS_SECURITY_REVIEW_FA.md) — گزارش امنیتی T65: auth/authz، validation، CORS/CSRF، cookie/header، secret/log، image/network، dependency audit و ریسک‌های پذیرفته‌شده
- [`../contracts/README.md`](../contracts/README.md) — قرارداد wire v1، سیاست نسخه‌دهی و روند تغییر schema‌ها
