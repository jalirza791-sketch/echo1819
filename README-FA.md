# راه‌اندازی نسخه ارتقایافته ECHO1819

## فایل‌های اضافه‌شده
- `functions/api/memorials.js`: نمایش فقط پرونده‌های تأییدشده.
- `functions/api/stories.js`: ثبت روایت‌ها با وضعیت pending.
- `functions/api/admin/stories.js`: فهرست و تأیید/رد روایت‌ها؛ فقط برای مدیر مجاز.
- `functions/api/admin/_auth.js`: اعتبارسنجی امضای Cloudflare Access JWT و ایمیل مدیر.
- `schema.sql`: ساخت جداول و ایندکس‌ها.

## ۱) بارگذاری پروژه
این پروژه برای Cloudflare Pages با Git integration ساخته شده است. فایل‌ها باید در ریشه مخزن قرار بگیرند؛ پوشه `functions` باید کنار `index.html` باشد. سپس commit و push کنید تا Pages دوباره deploy کند.

## ۲) اتصال D1
در Pages → Settings → Bindings → D1 database bindings:
- Variable name: `DB`
- D1 database: دیتابیس واقعی پروژه‌تان
سپس Save و یک deployment جدید انجام دهید.

## ۳) ساخت جداول
در D1 → Console، محتوای `schema.sql` را اجرا کنید. اگر قبلاً همین جداول را ساخته‌اید، اجرای دوباره به‌خاطر IF NOT EXISTS امن است.

## ۴) محافظت از API مدیر
این نسخه API مدیریت را با Cloudflare Access محافظت می‌کند. در Cloudflare Zero Trust یک Access application برای دامنه سایت بسازید و فقط ایمیل مدیر را مجاز کنید. سپس در Pages → Settings → Variables and Secrets این متغیرها را اضافه کنید:
- `ACCESS_TEAM_DOMAIN`: فقط دامنه تیم، مانند `example.cloudflareaccess.com` (بدون https://)
- `ACCESS_AUD`: Application AUD tag مربوط به Access application
- `ADMIN_EMAILS`: ایمیل مدیر یا چند ایمیل جداشده با کاما

**هرگز** ایمیل مدیر را فقط در فرانت‌اند بررسی نکنید و هیچ کلید محرمانه یا توکن را داخل `index.html` نگذارید. این نسخه برای پنل مدیریت گرافیکی، هنوز یک صفحه مدیریت ندارد؛ API امنِ فهرست/تأیید/رد آماده شده است.

## ۵) مسیرها
- `GET /api/memorials` — پرونده‌های تأییدشده
- `POST /api/stories` — ثبت روایت در انتظار بررسی
- `GET /api/admin/stories` — فهرست روایت‌های در انتظار بررسی (نیازمند Access)
- `PATCH /api/admin/stories` — بدنه JSON مثل `{"id":1,"action":"approve"}` یا `{"id":1,"action":"reject"}` (نیازمند Access)

## نکته درباره ورود گوگل
ورود گوگل عمومی هنوز فعال نشده است. ابتدا باید Google OAuth Client و مسیر callback امن تنظیم شوند. Cloudflare Access برای محافظت از مدیر استفاده شده و جایگزین ورود گوگل بازدیدکنندگان نیست. هرگز Client Secret را در چت یا کد سمت مرورگر قرار ندهید.
