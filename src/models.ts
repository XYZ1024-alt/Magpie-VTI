// VTI's models as magpie lists them.
import type { ModelRow, Models } from "./magpie"
import type { VtiModel } from "./vti"

// VTI's platform default model ids, from its API guide (平台默认模型 ID). A key
// with a mapping of its own answers /models with other ids under the same
// display names.
const PLATFORM = [
  { id: "vti-10", name: "VTI Mote" },
  { id: "vti-4", name: "VTI Comet" },
  { id: "vti-5", name: "VTI Planet" },
  { id: "vti-6", name: "VTI Nebula" },
  { id: "vti-7", name: "VTI Galaxy" },
  { id: "vti-8", name: "VTI Cosmos" },
  { id: "vti-9", name: "VTI Universe" },
  { id: "vti-14", name: "VTI Lork 4.3" },
  { id: "vti-15", name: "VTI Lork 4.5" },
  { id: "vti-16", name: "VTI Lork 4.7" },
  { id: "vti-11", name: "VTI Legacy COP 4.6" },
] as const

// Image and video models answer only /images and /videos, never a chat, so
// they are left out: known by their default id, or by their display name
// under a key's own mapping.
const MEDIA = [
  { id: "vti-17", name: "VTI Lork Video" },
  { id: "vti-18", name: "VTI Lork Image" },
] as const

const MEDIA_IDS: ReadonlySet<string> = new Set(MEDIA.map((m) => m.id))
const MEDIA_NAMES: ReadonlySet<string> = new Set(MEDIA.map((m) => m.name))

// The effort levels Anthropic Messages takes, as the AI SDK's anthropic options.
// magpie offers a model's levels only when the model reasons.
const VARIANTS = Object.fromEntries(["low", "medium", "high", "xhigh", "max"].map((effort) => [effort, { effort }]))

// VTI documents streaming, function tools and image input for its models.
const modelRow = (id: string, name: string): ModelRow => ({
  id,
  name,
  tool_call: true,
  reasoning: true,
  attachment: true,
  modalities: { input: ["text", "image"], output: ["text"] },
  capabilities: {
    toolcall: true,
    reasoning: true,
    attachment: true,
    input: { text: true, image: true },
    output: { text: true },
  },
  variants: VARIANTS,
})

// The models listed before an account is signed in.
export const DEFAULT_MODELS: Models = Object.fromEntries(PLATFORM.map((m) => [m.id, modelRow(m.id, m.name)]))

// The chat models an account's /models answer lists.
export const accountModels = (list: readonly VtiModel[]): Models =>
  Object.fromEntries(
    list
      .filter((m) => !MEDIA_IDS.has(m.id) && !MEDIA_NAMES.has(m.display_name ?? ""))
      .map((m) => [m.id, modelRow(m.id, m.display_name ?? m.id)]),
  )
