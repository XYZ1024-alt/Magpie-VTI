// The part of magpie's plugin contract this plugin implements: OpenCode's v1
// hooks (config, auth, provider) and magpie's own auth.usage.
// Reference: https://usemagpie.ai/docs/plugins

export type Auth = { readonly type: "api"; readonly key: string } | { readonly type: "oauth" | "wellknown" }

export type GetAuth = () => Promise<Auth | undefined>

type Modality = "text" | "image" | "audio" | "video" | "pdf"

// One model, in the fields both readers take: the config hook's model entry
// reads the top-level ones, provider.models reads `capabilities`.
export interface ModelRow {
  readonly id: string
  readonly name: string
  readonly tool_call: boolean
  readonly reasoning: boolean
  readonly attachment: boolean
  readonly modalities: { readonly input: readonly Modality[]; readonly output: readonly Modality[] }
  readonly capabilities: {
    readonly toolcall: boolean
    readonly reasoning: boolean
    readonly attachment: boolean
    readonly input: Readonly<Partial<Record<Modality, boolean>>>
    readonly output: Readonly<Partial<Record<Modality, boolean>>>
  }
  // reasoning levels by name, each with the options the AI SDK package is given
  readonly variants: Readonly<Record<string, { readonly effort: string }>>
}

export type Models = Readonly<Record<string, ModelRow>>

export interface ProviderConfig {
  readonly name: string
  // the AI SDK package, which decides the API the gateway sends requests in
  readonly npm: string
  readonly api: string
  readonly models: Models
}

export interface Config {
  provider?: Record<string, ProviderConfig>
}

export interface UsageWindow {
  readonly name: string
  // what is used and the allowance, in `unit`; magpie works out the share
  readonly amount?: number
  readonly limit?: number
  // a wallet: what is left, in `unit`, with no allowance to compare to
  readonly balance?: number
  readonly unit?: string
  // epoch seconds
  readonly resetsAt?: number
  // seconds the window runs
  readonly span?: number
  // the exact model ids the window counts
  readonly models?: readonly string[]
  // a model's family, and the group sharing one allowance: the card shows a
  // pool's own windows (no family) in place of its models'
  readonly family?: string
  readonly pool?: string
}

export interface UsageResult {
  readonly plan?: string
  // shown in place of the windows
  readonly error?: string
  readonly signIn?: "expired"
  readonly windows: readonly UsageWindow[]
}

export interface Hooks {
  readonly config: (cfg: Config) => Promise<void>
  readonly auth: {
    readonly provider: string
    readonly methods: readonly { readonly type: "api"; readonly label: string; readonly placeholder?: string }[]
    readonly loader: (getAuth: GetAuth) => Promise<{ readonly baseURL?: string; readonly apiKey?: string }>
    readonly usage: (getAuth: GetAuth) => Promise<UsageResult>
  }
  readonly provider: {
    readonly id: string
    readonly models: (provider: { readonly models: Models }, ctx?: { readonly auth?: Auth }) => Promise<Models>
  }
}
