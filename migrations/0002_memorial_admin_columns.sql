-- ECHO1819 migration 0002
-- فقط یک بار روی دیتابیس موجود اجرا شود.
-- اگر این ستون‌ها قبلاً وجود دارند، خطوط مربوط به آن‌ها را حذف کنید.
ALTER TABLE memorials ADD COLUMN source_url TEXT;
ALTER TABLE memorials ADD COLUMN image_url TEXT;
ALTER TABLE memorials ADD COLUMN status TEXT NOT NULL DEFAULT 'pending';

CREATE INDEX IF NOT EXISTS idx_memorials_status_created
  ON memorials(status, created_at);
