export async function onRequestPost() {
  return Response.json(
    { success: true, message: "از حساب مدیر خارج شدید." },
    {
      headers: {
        "Set-Cookie": "echo_admin=; HttpOnly; Secure; SameSite=Strict; Path=/; Max-Age=0",
        "Cache-Control": "no-store"
      }
    }
  );
}
