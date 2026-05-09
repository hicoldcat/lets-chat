import { getModels, getProviders, type KnownProvider } from "@earendil-works/pi-ai";

export type CustomProviderId = "custom-openai" | "custom-anthropic";
export type ProviderId = string;

export type ProviderConfig = {
  id: ProviderId;
  label: string;
  baseUrl: string;
  customModel?: boolean;
};

const CUSTOM_PROVIDERS = [
  { id: "custom-openai", label: "Custom OpenAI Compatible", baseUrl: "", customModel: true },
  { id: "custom-anthropic", label: "Custom Anthropic Compatible", baseUrl: "", customModel: true },
] satisfies ProviderConfig[];

function formatProviderLabel(provider: string) {
  return provider
    .split("-")
    .map((part) => {
      const lower = part.toLowerCase();
      if (lower === "ai") {
        return "AI";
      }
      if (lower === "cn" || lower === "ams" || lower === "sgp") {
        return lower.toUpperCase();
      }
      if (lower === "xai") {
        return "xAI";
      }
      return part.charAt(0).toUpperCase() + part.slice(1);
    })
    .join(" ");
}

export function getProviderConfigs(): ProviderConfig[] {
  const builtInProviders = getProviders().map((provider) => {
    const defaultModel = getModels(provider).find((model) => model.input.includes("text")) || getModels(provider)[0];

    return {
      id: provider,
      label: formatProviderLabel(provider),
      baseUrl: defaultModel?.baseUrl || "",
    };
  });

  return [...builtInProviders, ...CUSTOM_PROVIDERS];
}

export function isCustomProviderId(provider: string): provider is CustomProviderId {
  return provider === "custom-openai" || provider === "custom-anthropic";
}

export function isProviderId(provider: string): provider is KnownProvider {
  return getProviders().includes(provider as KnownProvider) || isCustomProviderId(provider);
}

export function getProviderConfig(provider: string) {
  return getProviderConfigs().find((item) => item.id === provider) || getProviderConfigs()[0];
}
