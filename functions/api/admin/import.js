
async function isAdmin(request, env) {
  try {
    const cookie = request.headers.get("Cookie") || "";
    const match = cookie.match(/(?:^|;\s*)echo_admin=([^;]+)/);
    if (!match) return false;

    const [expiresText, signature] = match[1].split(".");
    const expires = Number(expiresText);

    if (!Number.isInteger(expires) ||
        expires < Math.floor(Date.now() / 1000) ||
        !signature) return false;

    const key = await crypto.subtle.importKey(
      "raw",
      new TextEncoder().encode(env.SESSION_SECRET),
      { name: "HMAC", hash: "SHA-256" },
      false,
      ["verify"]
    );

    const binary = atob(
      signature.replace(/-/g, "+").replace(/_/g, "/") +
      "=".repeat((4 - signature.length % 4) % 4)
    );

    const bytes = Uint8Array.from(binary, c => c.charCodeAt(0));

    return await crypto.subtle.verify(
      "HMAC",
      key,
      bytes,
      new TextEncoder().encode(String(expires))
    );
  } catch {
    return false;
  }
}

export async function onRequestPost({ request, env }) {
  try {
    if (!env.SESSION_SECRET || !env.DB) {
      return Response.json({
        success: false,
        error: "تنظیمات سرور کامل نیست"
      }, { status: 503 });
    }

    if (!(await isAdmin(request, env))) {
      return Response.json({
        success: false,
        error: "دسترسی غیرمجاز"
      }, { status: 401 });
    }

    const data = await request.json();

    if (!Array.isArray(data.records) ||
        data.records.length === 0 ||
        data.records.length > 100) {
      return Response.json({
        success: false,
        error: "تعداد رکوردها باید بین ۱ تا ۱۰۰ باشد"
      }, { status: 400 });
    }

    let inserted = 0;
    let skipped = 0;

    for (const item of data.records) {
      const name = typeof item.name === "string"
        ? item.name.trim() : "";

      const description = typeof item.description === "string"
        ? item.description.trim() : "";

      const eventDate = typeof item.event_date === "string"
        ? item.event_date.trim() : "";

      const source = typeof item.source === "string"
        ? item.source.trim() : "";

      const sourceUrl = typeof item.source_url === "string"
        ? item.source_url.trim() : "";

      const imageUrl = typeof item.image_url === "string"
        ? item.image_url.trim() : "";

      if (!name || !source || !sourceUrl ||
          name.length > 200 ||
          description.length > 5000 ||
          source.length > 200) {
        skipped++;
        continue;
      }

      try {
        if (new URL(sourceUrl).protocol !== "https:") {
          skipped++;
          continue;
        }

        if (imageUrl &&
            new URL(imageUrl).protocol !== "https:") {
          skipped++;
          continue;
        }
      } catch {
        skipped++;
        continue;
      }

      const duplicate = await env.DB.prepare(`
        SELECT id FROM memorials
        WHERE LOWER(TRIM(name)) = LOWER(TRIM(?))
        AND COALESCE(event_date, '') = ?
        LIMIT 1
      `).bind(name, eventDate).first();

      if (duplicate) {
        skipped++;
        continue;
      }

      await env.DB.prepare(`
        INSERT INTO memorials
        (name, description, event_date, source,
         source_url, image_url, approved, status)
        VALUES (?, ?, ?, ?, ?, ?, 0, 'pending')
      `).bind(
        name,
        description,
        eventDate || null,
        source,
        sourceUrl,
        imageUrl || null
      ).run();

      inserted++;
    }

    return Response.json({
      success: true,
      inserted,
      skipped,
      status: "pending",
      message: `${inserted} یادمان وارد صف بررسی شد`
    });

  } catch (error) {
    return Response.json({
      success: false,
      error: "خطا در ثبت اطلاعات"
    }, { status: 500 });
  }
}
