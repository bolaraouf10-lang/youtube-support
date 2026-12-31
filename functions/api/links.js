
function json(data, status = 200) {
  return Response.json(data, {
    status,
    headers: { "Cache-Control": "no-store" }
  });
}

async function getLinks(env) {
  if (!env.YOUTUBE_LINKS) {
    throw new Error("YOUTUBE_LINKS binding is missing");
  }

  return await env.YOUTUBE_LINKS.get("links", "json") || [];
}

async function saveLinks(env, links) {
  await env.YOUTUBE_LINKS.put("links", JSON.stringify(links));
}

export async function onRequestGet({ env }) {
  try {
    const links = await getLinks(env);

    return json({
      links: links.map(({ id, url, date }) => ({
        id,
        url,
        date
      }))
    });
  } catch (error) {
    return json({
      error: String(error?.message || error)
    }, 500);
  }
}

export async function onRequestPost({ request, env }) {
  try {
    const body = await request.json();
    const url = String(body.url || "").trim();

    if (!/^https?:\/\/(www\.)?(youtube\.com|youtu\.be)\//i.test(url)) {
      return json({ error: "Invalid YouTube link" }, 400);
    }

    const links = await getLinks(env);

    if (links.some(link => link.url === url)) {
      return json({ error: "Link already exists" }, 409);
    }

    if (links.length >= 1000) {
      return json({ error: "Link limit reached" }, 400);
    }

    const id = crypto.randomUUID();
    const deleteKey = crypto.randomUUID();

    links.unshift({
      id,
      url,
      date: new Date().toISOString(),
      deleteKey
    });

    await saveLinks(env, links);

    return json({
      success: true,
      id,
      deleteKey
    });
  } catch (error) {
    return json({
      error: String(error?.message || error)
    }, 500);
  }
}

export async function onRequestDelete({ request, env }) {
  try {
    const body = await request.json();
    const id = String(body.id || "");
    const deleteKey = String(body.deleteKey || "");

    const links = await getLinks(env);
    const index = links.findIndex(link => link.id === id);

    if (index === -1) {
      return json({ error: "Link not found" }, 404);
    }

    if (!deleteKey || links[index].deleteKey !== deleteKey) {
      return json({ error: "Not allowed to delete this link" }, 403);
    }

    links.splice(index, 1);
    await saveLinks(env, links);

    return json({ success: true });
  } catch (error) {
    return json({
      error: String(error?.message || error)
    }, 500);
  }
}
