
export async function onRequestPatch({ request, env, params }) {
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

    if (!name || !source || name.length > 150 ||
        description.length > 3000 || eventDate.length > 30 ||
        source.length > 1000 || sourceUrl.length > 2000) {
      return Response.json({ error: "اطلاعات نامعتبر یا ناقص است" }, { status: 400 });
    }

    if (sourceUrl) {
      try {
        const url = new URL(sourceUrl);
        if (url.protocol !== "https:") throw new Error();
      } catch {
        return Response.json({ error: "لینک منبع باید معتبر و با HTTPS باشد" }, { status: 400 });
      }
    }

    const result = await env.DB.prepare(`
      UPDATE memorials
      SET name = ?, description = ?, event_date = ?,
          source = ?, source_url = ?, approved = 0, status = 'pending'
      WHERE id = ?
    `).bind(name, description, eventDate, source, sourceUrl, id).run();

    if (!result.meta.changes) {
      return Response.json({ error: "یادبود پیدا نشد" }, { status: 404 });
    }

    return Response.json({
      success: true,
      message: "ویرایش ذخیره شد؛ نیازمند بررسی دوباره است."
    });
  } catch {
    return Response.json({ error: "خطا در ویرایش" }, { status: 500 });
  }
}

export async function onRequestPost({ request, env, params }) {
  try {
    const id = Number(params.id);

    if (!Number.isInteger(id) || id < 1) {
      return Response.json({ error: "شناسه نامعتبر است" }, { status: 400 });
    }

    const data = await request.json();

    if (data.action === "approve") {
      await env.DB.prepare(`
        UPDATE memorials
        SET approved = 1, status = 'approved'
        WHERE id = ?
      `).bind(id).run();
    } else if (data.action === "reject") {
      await env.DB.prepare(`
        UPDATE memorials
        SET approved = 0, status = 'rejected'
        WHERE id = ?
      `).bind(id).run();
    } else {
      return Response.json({ error: "عملیات نامعتبر است" }, { status: 400 });
    }

    return Response.json({ success: true });
  } catch {
    return Response.json({ error: "خطا در تغییر وضعیت" }, { status: 500 });
  }
}

export async function onRequestDelete({ env, params }) {
  try {
    const id = Number(params.id);

    if (!Number.isInteger(id) || id < 1) {
      return Response.json({ error: "شناسه نامعتبر است" }, { status: 400 });
    }

    const result = await env.DB.prepare(
      "DELETE FROM memorials WHERE id = ?"
    ).bind(id).run();

    if (!result.meta.changes) {
      return Response.json({ error: "یادبود پیدا نشد" }, { status: 404 });
    }

    return Response.json({ success: true, message: "یادبود حذف شد" });
  } catch {
    return Response.json({ error: "خطا در حذف" }, { status: 500 });
  }
}
