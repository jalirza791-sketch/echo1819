async function isAdmin(request, env) {
  try {
    if (!env.SESSION_SECRET) return false;
    const cookie = request.headers.get("Cookie") || "";
    const match = cookie.match(/(?:^|;\\s*)echo_admin=([^;]+)/);
    if (!match) return false;
    const [expiresText, signatureText] = match[1].split(".");
    const expires = Number(expiresText);
    if (!Number.isSafeInteger(expires) ||
        expires <= Math.floor(Date.now() / 1000) ||
        !signatureText) return false;
    const base64 = signatureText.replace(/-/g, "+").replace(/_/g, "/");
    const padded = base64 + "=".repeat((4 - base64.length % 4) % 4);
    const signature = Uint8Array.from(atob(padded), c => c.charCodeAt(0));
    const key = await crypto.subtle.importKey(
      "raw",
      new TextEncoder().encode(env.SESSION_SECRET),
      { name: "HMAC", hash: "SHA-256" },
      false,
      ["verify"]
    );
    return await crypto.subtle.verify(
      "HMAC", key, signature, new TextEncoder().encode(String(expires))
    );
  } catch {
    return false;
  }
}

function unauthorized() {
  return Response.json(
    { success: false, error: "دسترسی غیرمجاز است" },
    { status: 401, headers: { "Cache-Control": "no-store" } }
  );
}

export async function onRequestGet({ request, env }) {
  if (!(await isAdmin(request, env))) return unauthorized();

  try {
    const result = await env.DB.prepare(`
      SELECT
        id, name, description, event_date, source, source_url,
        image_url, approved, status, created_at
      FROM memorials
      ORDER BY created_at DESC
      LIMIT 200
    `).all();

    return Response.json(
      { success: true, memorials: result.results || [] },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch {
    return Response.json(
      { success: false, error: "خطا در دریافت یادبودها" },
      { status: 500 }
    );
  }
}

export async function onRequestPost({ request, env }) {
  if (!(await isAdmin(request, env))) return unauthorized();

  try {
    const data = await request.json();

    if (!data || typeof data !== "object" || Array.isArray(data)) {
      return Response.json(
        { success: false, error: "اطلاعات نامعتبر است" },
        { status: 400 }
      );
    }

    const name = typeof data.name === "string" ? data.name.trim() : "";
    const description = typeof data.description === "string" ? data.description.trim() : "";
    const eventDate = typeof data.event_date === "string" ? data.event_date.trim() : "";
    const source = typeof data.source === "string" ? data.source.trim() : "";
    const sourceUrl = typeof data.source_url === "string" ? data.source_url.trim() : "";
    const imageUrl = typeof data.image_url === "string" ? data.image_url.trim() : "";

    if (!name || !source) {
      return Response.json(
        { success: false, error: "عنوان و منبع الزامی است" },
        { status: 400 }
      );
    }

    if (
      name.length > 150 || description.length > 3000 ||
      eventDate.length > 30 || source.length > 1000 ||
      sourceUrl.length > 2000 || imageUrl.length > 2000
    ) {
      return Response.json(
        { success: false, error: "متن بیش از حد طولانی است" },
        { status: 400 }
      );
    }

    for (const link of [sourceUrl, imageUrl]) {
      if (link) {
        try {
          const url = new URL(link);
          if (url.protocol !== "https:") throw new Error();
        } catch {
          return Response.json(
            { success: false, error: "لینک‌ها باید معتبر و HTTPS باشند" },
            { status: 400 }
          );
        }
      }
    }

    await env.DB.prepare(`
      INSERT INTO memorials (
        name, description, event_date, source, source_url,
        image_url, approved, status
      )
      VALUES (?, ?, ?, ?, ?, ?, 0, 'pending')
    `).bind(
      name, description, eventDate, source, sourceUrl, imageUrl
    ).run();

    return Response.json({
      success: true,
      message: "یادبود برای بررسی ثبت شد"
    });
  } catch {
    return Response.json(
      { success: false, error: "ثبت یادبود ناموفق بود" },
      { status: 500 }
    );
  }
}
