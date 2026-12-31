
export async function onRequestGet({ env }) {
  try {
    const result = await env.DB.prepare(`
      SELECT
        id,
        name,
        description,
        event_date,
        source,
        source_url,
        image_url,
        approved,
        status,
        created_at
      FROM memorials
      WHERE approved = 1
      ORDER BY created_at DESC
      LIMIT 200
    `).all();

    return Response.json({
      success: true,
      memorials: result.results || []
    });

  } catch (error) {
    return Response.json(
      {
        success: false,
        error: "خطا در دریافت یادبودها"
      },
      { status: 500 }
    );
  }
}


export async function onRequestPost({ request, env }) {
  try {
    const data = await request.json();

    if (!data || typeof data !== "object" || Array.isArray(data)) {
      return Response.json(
        { success: false, error: "اطلاعات نامعتبر است" },
        { status: 400 }
      );
    }

    const name = typeof data.name === "string"
      ? data.name.trim() : "";

    const description = typeof data.description === "string"
      ? data.description.trim() : "";

    const eventDate = typeof data.event_date === "string"
      ? data.event_date.trim() : "";

    const source = typeof data.source === "string"
      ? data.source.trim() : "";

    const sourceUrl = typeof data.source_url === "string"
      ? data.source_url.trim() : "";

    const imageUrl = typeof data.image_url === "string"
      ? data.image_url.trim() : "";

    if (!name || !source) {
      return Response.json(
        {
          success: false,
          error: "عنوان و منبع الزامی است"
        },
        { status: 400 }
      );
    }

    if (
      name.length > 150 ||
      description.length > 3000 ||
      eventDate.length > 30 ||
      source.length > 1000 ||
      sourceUrl.length > 2000 ||
      imageUrl.length > 2000
    ) {
      return Response.json(
        {
          success: false,
          error: "متن بیش از حد طولانی است"
        },
        { status: 400 }
      );
    }

    for (const link of [sourceUrl, imageUrl]) {
      if (link) {
        try {
          const url = new URL(link);

          if (url.protocol !== "https:") {
            throw new Error();
          }
        } catch {
          return Response.json(
            {
              success: false,
              error: "لینک‌ها باید معتبر و HTTPS باشند"
            },
            { status: 400 }
          );
        }
      }
    }

    await env.DB.prepare(`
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
    ).run();

    return Response.json({
      success: true,
      message: "یادبود برای بررسی ثبت شد"
    });

  } catch (error) {
    return Response.json(
      {
        success: false,
        error: "ثبت یادبود ناموفق بود"
      },
      { status: 500 }
    );
  }
}
