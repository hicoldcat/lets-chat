import { getModels, type KnownProvider } from "@earendil-works/pi-ai";

import { isCustomProviderId, isProviderId } from "@/lib/providers";

type ModelsRequest = {
  provider?: string;
};

export async function POST(request: Request) {
  try {
    const payload = (await request.json()) as ModelsRequest;
    const provider = payload.provider || "openai";

    if (!isProviderId(provider)) {
      return Response.json({ error: "不支持的模型供应商" }, { status: 400 });
    }

    if (isCustomProviderId(provider)) {
      return Response.json({ models: [], manualModel: true });
    }

    const models = getModels(provider as KnownProvider)
      .filter((model) => model.input.includes("text"))
      .map((model) => ({ id: model.id, reasoning: model.reasoning }))
      .sort((a, b) => a.id.localeCompare(b.id));

    return Response.json({ models });
  } catch {
    return Response.json({ error: "查询模型失败，请检查配置" }, { status: 500 });
  }
}
