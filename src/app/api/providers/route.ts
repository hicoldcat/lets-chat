import { getProviderConfigs } from "@/lib/providers";

export async function GET() {
  try {
    return Response.json({ providers: getProviderConfigs() });
  } catch {
    return Response.json({ error: "查询供应商失败" }, { status: 500 });
  }
}
