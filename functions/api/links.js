
function json(data, status = 200) {
  return Response.json(data, {
    status,
    headers: { "Cache-Control": "no-store" }
  });
}

function getHeaders(env) {
  return {
    Authorization: `Bearer ${env.GITHUB_TOKEN}`,
    Accept: "application/vnd.github+json",
    "User-Agent": "youtube-support-app",
    "X-GitHub-Api-Version": "2022-11-28"
  };
}

function checkEnv(env) {
  const names = [
    "GITHUB_OWNER",
    "GITHUB_REPO",
    "GITHUB_BRANCH",
    "GITHUB_TOKEN"
  ];

  const missing = names.filter(name => !env[name]);

  if (missing.length) {
    throw new Error("Missing Cloudflare variables: " + missing.join(", "));
  }
}

async function getData(env) {
  checkEnv(env);

  const url =
    `https://api.github.com/repos/${env.GITHUB_OWNER}/${env.GITHUB_REPO}/contents/data/links.json?ref=${env.GITHUB_BRANCH}`;

  const response = await fetch(url, {
    headers: getHeaders(env)
  });

  if (!response.ok) {
    throw new Error(
      `GitHub READ ${response.status}: ${await response.text()}`
    );
  }

  const file = await response.json();
  const content = atob(file.content.replace(/\n/g, ""));
  const data = JSON.parse(content);

  return {
    sha: file.sha,
    links: data.links || []
  };
}

async function saveData(env, data) {
  const url =
    `https://api.github.com/repos/${env.GITHUB_OWNER}/${env.GITHUB_REPO}/contents/data/links.json`;

  const content = btoa(
    unescape(encodeURIComponent(
      JSON.stringify({ links: data.links }, null, 2)
    ))
  );

  const response = await fetch(url, {
    method: "PUT",
    headers: {
      ...getHeaders(env),
      "Content-Type": "application/json"
    },
    body: JSON.stringify({
      message: "Update YouTube links",
      content,
      sha: data.sha,
      branch: env.GITHUB_BRANCH
    })
  });

  if (!response.ok) {
    throw new Error(
      `GitHub WRITE ${response.status}: ${await response.text()}`
    );
  }
}

export async function onRequestGet({ env }) {
  try {
    const data = await getData(env);

    return json({
      links: data.links.map(({ id, url, date }) => ({
        id, url, date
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

    const data = await getData(env);

    if (data.links.some(link => link.url === url)) {
      return json({ error: "Link already exists" }, 409);
    }

    const id = crypto.randomUUID();
    const deleteKey = crypto.randomUUID();

    data.links.unshift({
      id,
      url,
      date: new Date().toISOString(),
      deleteKey
    });

    await saveData(env, data);

    return json({ success: true, id, deleteKey });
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

    const data = await getData(env);
    const index = data.links.findIndex(link => link.id === id);

    if (index === -1) {
      return json({ error: "Link not found" }, 404);
    }

    if (!deleteKey || data.links[index].deleteKey !== deleteKey) {
      return json({ error: "Not allowed to delete this link" }, 403);
    }

    data.links.splice(index, 1);
    await saveData(env, data);

    return json({ success: true });
  } catch (error) {
    return json({
      error: String(error?.message || error)
    }, 500);
  }
}
