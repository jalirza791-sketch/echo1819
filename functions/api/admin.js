
async function isAdmin(request, env) {
  if (!env.SESSION_SECRET) return false;

  const cookie = request.headers.get("Cookie") || "";
  const match = cookie.match(/(?:^|;\s*)echo_admin=([^;]+)/);
  if (!match) return false;

  try {
    const [expiresText, signatureText] = match[1].split(".");
    const expires = Number(expiresText);

    if (!Number.isSafeInteger(expires) ||
        expires <= Math.floor(Date.now() / 1000) ||
        !signatureText) return false;

    const base64 = signatureText.replace(/-/g, "+").replace(/_/g, "/");
    const padded = base64 + "=".repeat((4 - base64.length % 4) % 4);
    const signature = Uint8Array.from(
      atob(padded), c => c.charCodeAt(0)
    );

    const key = await crypto.subtle.importKey(
      "raw",
      new TextEncoder().encode(env.SESSION_SECRET),
      { name: "HMAC", hash: "SHA-256" },
      false,
      ["verify"]
    );

    return await crypto.subtle.verify(
      "HMAC",
      key,
      signature,
      new TextEncoder().encode(String(expires))
    );
  } catch {
    return false;
  }
}

export async function onRequestGet({ request, env }) {
  if (!(await isAdmin(request, env))) {
    return Response.json({ error: "دسترسی غیرمجاز" }, { status: 401 });
  }

  try {
    const result = await env.DB.prepare(`
      SELECT id, name, description, event_date, source,
             source_url, image_url, status, created_at
      FROM memorials
      WHERE approved = 0
      ORDER BY created_at DESC
      LIMIT 500
    `).all();

    return Response.json({
      success: true,
      memorials: result.results || []
    });
  } catch {
    return Response.json(
      { error: "خطا در دریافت اطلاعات" },
      { status: 500 }
    );
  }
}

export async function onRequestPost({ request, env }) {
  if (!(await isAdmin(request, env))) {
    return Response.json({ error: "دسترسی غیرمجاز" }, { status: 401 });
  }

  try {
    const data = await request.json();
    const items = data?.items;

    if (!Array.isArray(items) || items.length > 500) {
      return Response.json(
        { error: "فهرست نامعتبر است؛ حداکثر ۵۰۰ مورد" },
        { status: 400 }
      );
    }

    let added = 0;
    let duplicates = 0;
    let invalid = 0;

    for (const item of items) {
      const name = typeof item?.name === "string"
        ? item.name.trim() : "";
      const source = typeof item?.source === "string"
        ? item.source.trim() : "";
      const description = typeof item?.description === "string"
        ? item.description.trim() : "";
      const eventDate = typeof item?.event_date === "string"
        ? item.event_date.trim() : "";
      const sourceUrl = typeof item?.source_url === "string"
        ? item.source_url.trim() : "";
      const imageUrl = typeof item?.image_url === "string"
        ? item.image_url.trim() : "";

      if (!name || !source ||
          name.length > 150 || source.length > 1000 ||
          description.length > 3000 || eventDate.length > 30 ||
          sourceUrl.length > 2000 || imageUrl.length > 2000) {
        invalid++;
        continue;
      }

      let linksValid = true;
      for (const link of [sourceUrl, imageUrl]) {
        if (link) {
          try {
            if (new URL(link).protocol !== "https:") linksValid = false;
          } catch {
            linksValid = false;
          }
        }
      }

      if (!linksValid) {
        invalid++;
        continue;
      }

      const existing = await env.DB.prepare(`
        SELECT id FROM memorials
        WHERE lower(trim(name)) = lower(trim(?))
        LIMIT 1
      `).bind(name).first();

      if (existing) {
        duplicates++;
        continue;
      }

      await env.DB.prepare(`
        INSERT INTO memorials
        (name, description, event_date, source,
         source_url, image_url, approved, status)
        VALUES (?, ?, ?, ?, ?, ?, 0, 'pending')
      `).bind(
        name, description, eventDate, source,
        sourceUrl, imageUrl
      ).run();

      added++;
    }

    return Response.json({
      success: true,
      added,
      duplicates,
      invalid,
      message: "ثبت گروهی انجام شد؛ همه موارد جدید در انتظار تأیید هستند."
    });
  } catch {
    return Response.json(
      { error: "ثبت گروهی ناموفق بود" },
      { status: 500 }
    );
  }
}
