
export async function onRequestPost({ request, env }) {
  try {
    if (!env.ADMIN_PASSWORD || !env.SESSION_SECRET) {
      return Response.json(
        { success: false, error: "Server configuration error" },
        { status: 503 }
      );
    }

    const data = await request.json();

    if (
      typeof data.password !== "string" ||
      data.password.length > 200 ||
      data.password !== env.ADMIN_PASSWORD
    ) {
      return Response.json(
        { success: false, error: "رمز اشتباه است" },
        { status: 401 }
      );
    }

    const expires = Math.floor(Date.now() / 1000) + 28800;
    const encoder = new TextEncoder();

    const key = await crypto.subtle.importKey(
      "raw",
      encoder.encode(env.SESSION_SECRET),
      { name: "HMAC", hash: "SHA-256" },
      false,
      ["sign"]
    );

    const signature = await crypto.subtle.sign(
      "HMAC",
      key,
      encoder.encode(String(expires))
    );

    const encoded = btoa(
      String.fromCharCode(...new Uint8Array(signature))
    )
      .replace(/\+/g, "-")
      .replace(/\//g, "_")
      .replace(/=+$/, "");

    return Response.json(
      { success: true, message: "ورود موفق بود" },
      {
        headers: {
          "Set-Cookie":
            `echo_admin=${expires}.${encoded}; HttpOnly; Secure; SameSite=Strict; Path=/; Max-Age=28800`,
          "Cache-Control": "no-store"
        }
      }
    );
  } catch {
    return Response.json(
      { success: false, error: "درخواست نامعتبر است" },
      { status: 400 }
    );
  }
}
