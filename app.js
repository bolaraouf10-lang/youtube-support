const form = document.getElementById("linkForm");
const input = document.getElementById("linkInput");
const message = document.getElementById("message");
const linksList = document.getElementById("linksList");

const STORAGE_KEY = "my-youtube-delete-keys";

function getMyKeys() {
  try {
    return JSON.parse(localStorage.getItem(STORAGE_KEY)) || {};
  } catch {
    return {};
  }
}

function saveMyKey(id, key) {
  const keys = getMyKeys();
  keys[id] = key;
  localStorage.setItem(STORAGE_KEY, JSON.stringify(keys));
}

function removeMyKey(id) {
  const keys = getMyKeys();
  delete keys[id];
  localStorage.setItem(STORAGE_KEY, JSON.stringify(keys));
}

async function loadLinks() {
  try {
    const response = await fetch("/api/links");
    const data = await response.json();

    if (!response.ok) throw new Error();

    linksList.innerHTML = "";

    if (!data.links.length) {
      linksList.textContent = "لا توجد روابط حتى الآن.";
      return;
    }

    const myKeys = getMyKeys();

    data.links.forEach(link => {
      const card = document.createElement("div");
      card.className = "link-card";

      const a = document.createElement("a");
      a.href = link.url;
      a.target = "_blank";
      a.rel = "noopener noreferrer";
      a.textContent = link.url;

      card.appendChild(a);

      if (myKeys[link.id]) {
        const deleteButton = document.createElement("button");
        deleteButton.className = "delete-button";
        deleteButton.textContent = "حذف الرابط";

        deleteButton.addEventListener("click", async () => {
          if (!confirm("هل تريد حذف هذا الرابط؟")) return;

          deleteButton.disabled = true;
          deleteButton.textContent = "جاري الحذف...";

          try {
            const result = await fetch("/api/links", {
              method: "DELETE",
              headers: {
                "Content-Type": "application/json"
              },
              body: JSON.stringify({
                id: link.id,
                deleteKey: myKeys[link.id]
              })
            });

            const answer = await result.json();

            if (!result.ok) {
              throw new Error(answer.error || "فشل الحذف");
            }

            removeMyKey(link.id);
            await loadLinks();
          } catch (error) {
            alert(error.message);
            deleteButton.disabled = false;
            deleteButton.textContent = "حذف الرابط";
          }
        });

        card.appendChild(deleteButton);
      }

      linksList.appendChild(card);
    });
  } catch {
    linksList.textContent = "حدث خطأ أثناء تحميل الروابط.";
  }
}

form.addEventListener("submit", async event => {
  event.preventDefault();

  const url = input.value.trim();

  message.textContent = "جاري النشر...";

  try {
    const response = await fetch("/api/links", {
      method: "POST",
      headers: {
        "Content-Type": "application/json"
      },
      body: JSON.stringify({ url })
    });

    const data = await response.json();

    if (!response.ok) {
      throw new Error(data.error || "فشل النشر");
    }

    saveMyKey(data.id, data.deleteKey);

    message.textContent = "تم نشر الرابط بنجاح!";
    input.value = "";

    await loadLinks();
  } catch (error) {
    message.textContent = error.message || "حدث خطأ.";
  }
});

loadLinks();
