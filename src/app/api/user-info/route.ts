type UserInfoRequest = {
  apiKey?: string;
  baseUrl?: string;
};

type UserInfoResponse = {
  id?: string;
  name?: string;
  email?: string;
  user?: {
    id?: string;
    name?: string;
    email?: string;
  };
  data?: {
    id?: string;
    name?: string;
    email?: string;
  };
  error?: {
    message?: string;
  };
};

function normalizeBaseUrl(baseUrl: string) {
  return baseUrl.replace(/\/$/, "");
}

function buildUserInfoCandidates(baseUrl: string) {
  const normalized = normalizeBaseUrl(baseUrl);
  return [
    `${normalized}/users/me`,
    `${normalized}/user`,
    `${normalized}/me`,
    `${normalized}/account`,
  ];
}

function extractDisplayName(payload: UserInfoResponse) {
  return (
    payload.name ||
    payload.user?.name ||
    payload.data?.name ||
    payload.email ||
    payload.user?.email ||
    payload.data?.email ||
    payload.id ||
    payload.user?.id ||
    payload.data?.id ||
    "当前用户"
  );
}

export async function POST(request: Request) {
  try {
    const payload = (await request.json()) as UserInfoRequest;
    const apiKey = payload.apiKey?.trim();
    const baseUrl = payload.baseUrl?.trim();

    if (!apiKey || !baseUrl) {
      return Response.json({ error: "请先填写 API Key 和 Base URL" }, { status: 400 });
    }

    const candidates = buildUserInfoCandidates(baseUrl);
    let lastError = "用户信息查询失败";

    for (const endpoint of candidates) {
      try {
        const upstream = await fetch(endpoint, {
          method: "GET",
          headers: {
            Authorization: `Bearer ${apiKey}`,
            "Content-Type": "application/json",
          },
        });

        let data: UserInfoResponse = {};
        try {
          data = (await upstream.json()) as UserInfoResponse;
        } catch {
          data = {};
        }

        if (upstream.ok) {
          return Response.json({
            success: true,
            displayName: extractDisplayName(data),
          });
        }

        lastError = data.error?.message || `接口返回 ${upstream.status}`;
      } catch {
        lastError = "网络请求失败";
      }
    }

    return Response.json({ error: `连接失败：${lastError}` }, { status: 400 });
  } catch {
    return Response.json({ error: "连接失败：请求格式错误" }, { status: 400 });
  }
}
