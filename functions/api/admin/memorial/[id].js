
async function isAdmin(request, env) {
  try {
    if (!env.SESSION_SECRET) return false;

    const cookie = request.headers.get("Cookie") || "";
    const match = cookie.match(/(?:^|;\s*)echo_admin=([^;]+)/);
    if (!match) return false;

    const [expiresText, signatureText] = match[1].split(".");
    const expires = Number(expiresText);

    if (
      !Number.isSafeInteger(expires) ||
      expires <= Math.floor(Date.now() / 1000) ||
      !signatureText
    ) return false;

    const base64 = signatureText.replace(/-/g, "+").replace(/_/g, "/");
    const padded = base64 + "=".repeat((4 - base64.length % 4) % 4);
    const signature = Uint8Array.from(
      atob(padded),
      c => c.charCodeAt(0)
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

async function authorize(request, env) {
  if (!(await isAdmin(request, env))) {
    return Response.json(
      { error: "دسترسی غیرمجاز است" },
      { status: 401 }
    );
  }
  return null;
}

export async function onRequestPatch({ request, env, params }) {
  const denied = await authorize(request, env);
  if (denied) return denied;

  try {
    const id = Number(params.id);
    if (!Number.isInteger(id) || id < 1) {
      return Response.json({ error: "شناسه نامعتبر است" }, { status: 400 });
    }

    const data = await request.json();
    const name = typeof data.name === "string" ? data.name.trim() : "";
    const description = typeof data.description === "string" ? data.description.trim() : "";
    const eventDate = typeof data.event_date === "string" ? data.event_date.trim() : "";
    const source = typeof data.source === "string" ? data.source.trim() : "";
    const sourceUrl = typeof data.source_url === "string" ? data.source_url.trim() : "";
    const imageUrl = typeof data.image_url === "string" ? data.image_url.trim() : "";

    if (!name || !source || name.length > 150 ||
        description.length > 3000 || eventDate.length > 30 ||
        source.length > 1000 || sourceUrl.length > 2000 ||
        imageUrl.length > 2000) {
      return Response.json({ error: "اطلاعات نامعتبر یا ناقص است" }, { status: 400 });
    }

    for (const link of [sourceUrl, imageUrl]) {
      if (link) {
        try {
          if (new URL(link).protocol !== "https:") throw new Error();
        } catch {
          return Response.json({ error: "لینک باید معتبر و HTTPS باشد" }, { status: 400 });
        }
      }
    }

    const result = await env.DB.prepare(`
      UPDATE memorials
      SET name=?, description=?, event_date=?, source=?,
          source_url=?, image_url=?, approved=0, status='pending'
      WHERE id=?
    `).bind(name, description, eventDate, source, sourceUrl, imageUrl, id).run();

    if (!result.meta.changes) {
      return Response.json({ error: "یادبود پیدا نشد" }, { status: 404 });
    }

    return Response.json({ success: true, message: "ذخیره شد و به بررسی دوباره نیاز دارد." });
  } catch {
    return Response.json({ error: "خطا در ویرایش" }, { status: 500 });
  }
}

export async function onRequestPost({ request, env, params }) {
  const denied = await authorize(request, env);
  if (denied) return denied;

  try {
    const id = Number(params.id);
    if (!Number.isInteger(id) || id < 1) {
      return Response.json({ error: "شناسه نامعتبر است" }, { status: 400 });
    }

    const data = await request.json();
    if (!data || !["approve", "reject"].includes(data.action)) {
      return Response.json({ error: "عملیات نامعتبر است" }, { status: 400 });
    }

    const approved = data.action === "approve" ? 1 : 0;
    const status = data.action === "approve" ? "approved" : "rejected";

    const result = await env.DB.prepare(
      "UPDATE memorials SET approved=?, status=? WHERE id=?"
    ).bind(approved, status, id).run();

    if (!result.meta.changes) {
      return Response.json({ error: "یادبود پیدا نشد" }, { status: 404 });
    }

    return Response.json({ success: true, message: "وضعیت تغییر کرد." });
  } catch {
    return Response.json({ error: "خطا در تغییر وضعیت" }, { status: 500 });
  }
}

export async function onRequestDelete({ request, env, params }) {
  const denied = await authorize(request, env);
  if (denied) return denied;

  try {
    const id = Number(params.id);
    if (!Number.isInteger(id) || id < 1) {
      return Response.json({ error: "شناسه نامعتبر است" }, { status: 400 });
    }

    const result = await env.DB.prepare(
      "DELETE FROM memorials WHERE id=?"
    ).bind(id).run();

    if (!result.meta.changes) {
      return Response.json({ error: "یادبود پیدا نشد" }, { status: 404 });
    }

    return Response.json({ success: true, message: "یادبود حذف شد" });
  } catch {
    return Response.json({ error: "خطا در حذف" }, { status: 500 });
  }
}
