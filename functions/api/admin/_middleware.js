
export async function onRequest({ request, env, next }) {
  try {
    if (!env.SESSION_SECRET) {
      return new Response("Server configuration error", {
        status: 503
      });
    }

    const cookie = request.headers.get("Cookie") || "";
    const match = cookie.match(/(?:^|;\s*)echo_admin=([^;]+)/);

    if (!match) {
      return new Response("Unauthorized", { status: 401 });
    }

    const [expiresText, signatureText] = match[1].split(".");
    const expires = Number(expiresText);

    if (
      !Number.isSafeInteger(expires) ||
      expires <= Math.floor(Date.now() / 1000) ||
      !signatureText
    ) {
      return new Response("Unauthorized", { status: 401 });
    }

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

    const valid = await crypto.subtle.verify(
      "HMAC",
      key,
      signature,
      new TextEncoder().encode(String(expires))
    );

    if (!valid) {
      return new Response("Unauthorized", { status: 401 });
    }

    return await next();

  } catch {
    return new Response("Authentication error", { status: 401 });
  }
}
