// VTI's API at vps.town: the endpoints this plugin reads, their bodies as
// VTI sends them, and its failures as errors magpie understands.
import * as v from "valibot"

// The OpenAI base URL of VTI's API guide. Anthropic Messages is served under
// the same path ({BASE_URL}/messages), and so are /models and /usage.
export const BASE_URL = "https://vps.town/connector/ai/v1"

const TIMEOUT_MS = 15_000

// VTC amounts come as decimal strings.
const vtc = v.pipe(v.string(), v.decimal(), v.transform(Number))

const ModelListSchema = v.object({
  data: v.array(v.object({ id: v.pipe(v.string(), v.nonEmpty()), display_name: v.optional(v.string()) })),
})

const CycleSchema = v.object({
  available: vtc,
  granted: vtc,
  // epoch seconds
  next_restore_at: v.number(),
  window_days: v.number(),
})

const UsageSchema = v.object({
  unit: v.string(),
  // remaining_vtc is null when the key has no limit of its own
  key: v.object({ limit_vtc: v.nullable(vtc), remaining_vtc: v.nullable(vtc) }),
  // what each model can spend now; models may share one card, so these never add up
  models: v.array(v.object({ id: v.string(), available_vtc: vtc })),
  // only a key without model or amount limits reads its account's cards
  plans: v.nullish(
    v.array(v.object({ name: v.string(), week: v.optional(CycleSchema), month: v.optional(CycleSchema) })),
    [],
  ),
})

const ErrorSchema = v.object({ error: v.object({ message: v.string() }) })

export type VtiModel = v.InferOutput<typeof ModelListSchema>["data"][number]
export type VtiCycle = v.InferOutput<typeof CycleSchema>
export type VtiUsage = v.InferOutput<typeof UsageSchema>

// A refused key carries magpie's sign-in mark: the account then asks to be
// signed in again.
export type VtiError = Error & { readonly status: number; readonly signIn?: "expired" }

export const isSignInExpired = (error: Error): error is VtiError => "signIn" in error && error.signIn === "expired"

function failure(path: string, res: Response, text: string): VtiError {
  const vendor = v.safeParse(v.pipe(v.string(), v.parseJson(), ErrorSchema), text)
  const said = vendor.success ? vendor.output.error.message : text.slice(0, 200) || res.statusText
  const retry = res.status === 429 ? `; retry after ${res.headers.get("retry-after") ?? "a minute"}s` : ""
  const error = new Error(`VTI ${path} answered HTTP ${res.status}: ${said}${retry}`)
  return Object.assign(error, { status: res.status, ...(res.status === 401 ? { signIn: "expired" as const } : {}) })
}

async function getJson<const TSchema extends v.GenericSchema>(
  path: string,
  key: string,
  schema: TSchema,
): Promise<v.InferOutput<TSchema>> {
  let res: Response
  try {
    res = await fetch(`${BASE_URL}${path}`, {
      headers: { authorization: `Bearer ${key}`, accept: "application/json" },
      signal: AbortSignal.timeout(TIMEOUT_MS),
    })
  } catch (cause) {
    throw new Error(`VTI ${path} unreachable: ${cause instanceof Error ? cause.message : String(cause)}`, { cause })
  }
  const text = await res.text()
  if (!res.ok) throw failure(path, res, text)
  const body = v.safeParse(v.pipe(v.string(), v.parseJson(), schema), text)
  if (!body.success) throw new Error(`VTI ${path} answered an unexpected body: ${v.summarize(body.issues)}`)
  return body.output
}

export const fetchModels = async (key: string): Promise<VtiModel[]> =>
  (await getJson("/models", key, ModelListSchema)).data

// A read-only extension that spends no quota; VTI allows 12 reads a minute
// per account and answers 429 with Retry-After beyond that.
export const fetchUsage = (key: string): Promise<VtiUsage> => getJson("/usage", key, UsageSchema)
