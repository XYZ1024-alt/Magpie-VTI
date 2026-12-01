// magpie provider plugin for VTI (vps.town).
//
// magpie calls every function this module exports as a plugin, so it exports
// the plugin alone.
import type { Hooks } from "./magpie"
import { accountModels, DEFAULT_MODELS } from "./models"
import { usageCard } from "./usage"
import { BASE_URL, fetchModels, fetchUsage, isSignInExpired } from "./vti"

const PROVIDER_ID = "vti"

export const VtiPlugin = async (): Promise<Hooks> => ({
  config: async (cfg) => {
    cfg.provider ??= {}
    // `??=` keeps a provider the user configured in plugins.json.
    cfg.provider[PROVIDER_ID] ??= {
      name: "VTI",
      // Anthropic Messages, at {BASE_URL}/messages
      npm: "@ai-sdk/anthropic",
      api: BASE_URL,
      models: DEFAULT_MODELS,
    }
  },

  auth: {
    provider: PROVIDER_ID,
    methods: [{ type: "api", label: "VTI API key", placeholder: "sk-vt-…" }],
    loader: async (getAuth) => {
      const auth = await getAuth()
      return auth?.type === "api" ? { baseURL: BASE_URL, apiKey: auth.key } : {}
    },
    usage: async (getAuth) => {
      const auth = await getAuth()
      if (auth?.type !== "api") return { windows: [] }
      try {
        return usageCard(await fetchUsage(auth.key))
      } catch (error) {
        if (error instanceof Error && isSignInExpired(error)) {
          return { error: error.message, signIn: "expired", windows: [] }
        }
        throw error
      }
    },
  },

  provider: {
    id: PROVIDER_ID,
    // A throw keeps the list magpie had; one with signIn "expired" marks the account.
    models: async (provider, { auth } = {}) =>
      auth?.type === "api" ? accountModels(await fetchModels(auth.key)) : provider.models,
  },
})
