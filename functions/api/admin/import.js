async function isAdmin(request, env) {
  try {
    if (!env.SESSION_SECRET) return false;

    const cookie = request.headers.get("Cookie") || "";
    const match = cookie.match(/(?:^|;\s*)echo_admin=([^;]+)/);
    if (!match) return false;

    const parts = decodeURIComponent(match[1]).split(".");
    if (parts.length !== 2) return false;

    const expires = Number(parts[0]);
    if (!Number.isSafeInteger(expires) ||
        expires <= Math.floor(Date.now() / 1000)) return false;

    const key = await crypto.subtle.importKey(
      "raw",
      new TextEncoder().encode(env.SESSION_SECRET),
      { name: "HMAC", hash: "SHA-256" },
      false,
      ["verify"]
    );

    const base64 = parts[1]
      .replace(/-/g, "+")
      .replace(/_/g, "/");

    const padded = base64 + "=".repeat((4 - base64.length % 4) % 4);
    const binary = atob(padded);
    const signature = Uint8Array.from(
      binary,
      c => c.charCodeAt(0)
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

function validUrl(value) {
  try {
    return new URL(value).protocol === "https:";
  } catch {
    return false;
  }
}

export async function onRequestPost({ request, env }) {
  try {
    if (!(await isAdmin(request, env))) {
      return Response.json(
        { success: false, error: "دسترسی مدیر تأیید نشد." },
        { status: 401 }
      );
    }

    if (!env.DB) {
      return Response.json(
        { success: false, error: "اتصال دیتابیس پیدا نشد." },
        { status: 503 }
      );
    }

    const data = await request.json();

    if (!Array.isArray(data.records) ||
        data.records.length === 0 ||
        data.records.length > 100) {
      return Response.json(
        {
          success: false,
          error: "فهرست باید بین ۱ تا ۱۰۰ رکورد داشته باشد."
        },
        { status: 400 }
      );
    }

    const statements = [];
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

      if (
        !name ||
        !source ||
        !validUrl(sourceUrl) ||
        !validUrl(imageUrl) ||
        name.length > 200 ||
        description.length > 5000 ||
        eventDate.length > 50 ||
        source.length > 300
      ) {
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

      statements.push(
        env.DB.prepare(`
          INSERT INTO memorials (
            name,
            description,
            event_date,
            source,
            source_url,
            image_url,
            approved,
            status
          )
          VALUES (?, ?, ?, ?, ?, ?, 0, 'pending')
        `).bind(
          name,
          description,
          eventDate,
          source,
          sourceUrl,
          imageUrl
        )
      );
    }

    if (statements.length > 0) {
      await env.DB.batch(statements);
    }

    return Response.json({
      success: true,
      inserted: statements.length,
      skipped,
      status: "pending",
      message: "رکوردها برای بررسی مدیر ثبت شدند."
    });

  } catch (error) {
    return Response.json(
      {
        success: false,
        error: "خطا در ورود گروهی اطلاعات."
      },
      { status: 500 }
    );
  }
}
