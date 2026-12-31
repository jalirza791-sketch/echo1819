
<!DOCTYPE html>
<html lang="fa" dir="rtl">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="theme-color" content="#070912">
<title>مدیریت ECHO1819</title>
<style>
*{box-sizing:border-box}
body{margin:0;background:#070912;color:#f3f4f6;font-family:Tahoma,Arial,sans-serif;padding:20px}
main{max-width:850px;margin:30px auto}
h1{color:#d8b879;text-align:center}
.subtitle{text-align:center;color:#9ca3af}
.toolbar{display:flex;justify-content:space-between;align-items:center;gap:10px;margin:25px 0}
button{border:0;border-radius:9px;padding:11px 16px;cursor:pointer;font-weight:bold}
.refresh{background:#263449;color:white}
.item{background:#111827;border:1px solid #29344b;border-radius:14px;padding:17px;margin:13px 0}
.item h3{color:#e6c98d;margin-top:0}
.info{color:#b8c1d1;line-height:2;overflow-wrap:anywhere}
.actions{display:flex;gap:8px;flex-wrap:wrap;margin-top:15px}
.approve{background:#176b45;color:white}
.reject{background:#9b6520;color:white}
.delete{background:#8c303b;color:white}
#message{text-align:center;color:#d8b879;padding:15px}
.empty{text-align:center;color:#9ca3af;padding:35px}
a{color:#8fc8ff}
</style>
</head>
<body>
<main>
<h1>پنل مدیریت ECHO1819</h1>
<p class="subtitle">مدیریت یادمان‌های در انتظار بررسی</p>

<div class="toolbar">
<strong id="count">در حال بارگذاری...</strong>
<button class="refresh" onclick="loadItems()">به‌روزرسانی</button>
</div>

<div id="message"></div>
<div id="items"></div>
</main>

<script>
const itemsBox = document.getElementById("items");
const message = document.getElementById("message");
const count = document.getElementById("count");

function safe(value) {
  return String(value ?? "").replace(/[&<>"']/g, char => ({
    "&":"&amp;",
    "<":"&lt;",
    ">":"&gt;",
    '"':"&quot;",
    "'":"&#39;"
  })[char]);
}

function safeUrl(value) {
  try {
    const url = new URL(value);
    return url.protocol === "https:" ? safe(url.href) : "#";
  } catch {
    return "#";
  }
}

async function loadItems() {
  itemsBox.innerHTML = "";
  message.textContent = "در حال دریافت اطلاعات...";
  count.textContent = "";

  try {
    const response = await fetch("/api/admin", {
      credentials: "same-origin",
      cache: "no-store"
    });

    if (response.status === 401) {
      message.textContent = "نشست مدیر معتبر نیست؛ ابتدا وارد شوید.";
      return;
    }

    const data = await response.json();

    if (!response.ok) {
      throw new Error(data.error || "خطا در دریافت اطلاعات");
    }

    // اصلاح شد: admin.js فهرست را با نام memorials می‌فرستد.
    const records = data.memorials;

    if (!Array.isArray(records)) {
      throw new Error("ساختار پاسخ API نامعتبر است");
    }

    count.textContent = "تعداد در انتظار: " + records.length;
    message.textContent = "";

    if (!records.length) {
      itemsBox.innerHTML =
        '<div class="empty">یادمان در انتظاری وجود ندارد.</div>';
      return;
    }

    itemsBox.innerHTML = records.map(item => `
      <article class="item">
        <h3>${safe(item.name)}</h3>
        <div class="info">
          <div>شناسه: ${safe(item.id)}</div>
          <div>تاریخ: ${safe(item.event_date || "ثبت نشده")}</div>
          <div>منبع: ${safe(item.source || "ثبت نشده")}</div>
          <div>توضیحات: ${safe(item.description || "بدون توضیحات")}</div>
          ${item.source_url
            ? `<div>لینک منبع: <a href="${safeUrl(item.source_url)}" target="_blank" rel="noopener noreferrer">مشاهده منبع</a></div>`
            : ""}
          ${item.image_url
            ? `<div>لینک تصویر: <a href="${safeUrl(item.image_url)}" target="_blank" rel="noopener noreferrer">مشاهده تصویر</a></div>`
            : ""}
        </div>
        <div class="actions">
          <button class="approve" onclick="changeStatus(${Number(item.id)},'approve')">تأیید</button>
          <button class="reject" onclick="changeStatus(${Number(item.id)},'reject')">رد</button>
          <button class="delete" onclick="removeItem(${Number(item.id)})">حذف</button>
        </div>
      </article>
    `).join("");

  } catch (error) {
    message.textContent = error.message || "ارتباط با سرور برقرار نشد.";
  }
}

async function changeStatus(id, action) {
  const label = action === "approve" ? "تأیید" : "رد";
  if (!confirm("از " + label + " این یادمان مطمئنی؟")) return;

  try {
    const response = await fetch("/api/memorials/" + id, {
      method: "POST",
      credentials: "same-origin",
      headers: {"Content-Type":"application/json"},
      body: JSON.stringify({action})
    });

    const data = await response.json();
    if (!response.ok) {
      throw new Error(data.error || "عملیات ناموفق بود");
    }

    message.textContent = data.message || "انجام شد";
    await loadItems();
  } catch (error) {
    message.textContent = error.message;
  }
}

async function removeItem(id) {
  if (!confirm("این یادمان برای همیشه حذف شود؟")) return;

  try {
    const response = await fetch("/api/memorials/" + id, {
      method: "DELETE",
      credentials: "same-origin"
    });

    const data = await response.json();
    if (!response.ok) {
      throw new Error(data.error || "حذف ناموفق بود");
    }

    message.textContent = data.message || "حذف شد";
    await loadItems();
  } catch (error) {
    message.textContent = error.message;
  }
}

loadItems();
</script>
</body>
</html>
