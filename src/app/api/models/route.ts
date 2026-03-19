import { buildProviderHeaders, getProviderConfig, joinBaseUrl, type ProviderId } from "@/lib/providers";

type ModelsRequest = {
  provider?: ProviderId;
  apiKey?: string;
  baseUrl?: string;
};

type ModelsResponse = {
  data?: Array<{
    id?: string;
  }>;
  error?: {
    message?: string;
  };
};

export async function POST(request: Request) {
  try {
    const payload = (await request.json()) as ModelsRequest;
    const provider = payload.provider || "openai";
    const apiKey = payload.apiKey?.trim();
    const baseUrl = payload.baseUrl?.trim();
    // Query model list from provider-specific models endpoint.
    const providerConfig = getProviderConfig(provider);

    if (!apiKey || !baseUrl) {
      return Response.json({ error: "请先填写 API Key 和 Base URL" }, { status: 400 });
    }

    const endpoint = joinBaseUrl(baseUrl, providerConfig.modelsPath);
    const upstream = await fetch(endpoint, {
      method: "GET",
      headers: buildProviderHeaders(provider, apiKey),
    });

    const data = (await upstream.json()) as ModelsResponse;
    if (!upstream.ok) {
      return Response.json({ error: data.error?.message || "查询模型失败" }, { status: upstream.status });
    }

    const models = (data.data || [])
      .map((item) => item.id)
      .filter((item): item is string => typeof item === "string" && item.length > 0)
      .sort((a, b) => a.localeCompare(b));

    return Response.json({ models });
  } catch {
    return Response.json({ error: "查询模型失败，请检查配置" }, { status: 500 });
  }
}
