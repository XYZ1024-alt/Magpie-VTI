import { afterEach, describe, expect, spyOn, test } from "bun:test"
import { VtiPlugin } from "./index"
import type { GetAuth } from "./magpie"

const fetchSpy = spyOn(globalThis, "fetch")
afterEach(() => fetchSpy.mockReset())

const answer = (status: number, body: object | string, headers?: Record<string, string>) =>
  fetchSpy.mockResolvedValueOnce(
    new Response(typeof body === "string" ? body : JSON.stringify(body), { status, ...(headers ? { headers } : {}) }),
  )

const getAuth: GetAuth = async () => ({ type: "api", key: "sk-vt-test" })

// GET /usage of a key without limits on an account with a Sonata card
// (trimmed to three models).
const SONATA = {
  as_of: 1796111207,
  key: { limit_vtc: null, remaining_vtc: null, reserved_vtc: "494204.4", spent_vtc: "190340118.578" },
  models: [
    { available_vtc: "21303388.39", id: "gpt-6-luna" },
    { available_vtc: "21358388.39", id: "qwen3.8" },
    { available_vtc: "0", id: "vti-16" },
  ],
  object: "usage",
  plans: [
    {
      month: {
        available: "66903388.39",
        granted: "69600000",
        next_restore_at: 1798619263,
        period_started_at: 1796027263,
        reserved: "494204.4",
        used: "2202407.21",
        window_days: 30,
      },
      name: "Sonata",
      week: {
        available: "21303388.39",
        granted: "24000000",
        next_restore_at: 1796634769,
        period_started_at: 1796029969,
        reserved: "494204.4",
        used: "2202407.21",
        window_days: 7,
      },
    },
  ],
  unit: "VTC",
}

describe("auth.usage", () => {
  test("reads a card's cycles and each model's available VTC", async () => {
    answer(200, SONATA)
    const card = await (await VtiPlugin()).auth.usage(getAuth)

    const [url, init] = fetchSpy.mock.calls[0] ?? []
    expect(url).toBe("https://vps.town/connector/ai/v1/usage")
    expect(new Headers(init?.headers).get("authorization")).toBe("Bearer sk-vt-test")

    expect(card.plan).toBe("Sonata")
    const [weekly, monthly, ...models] = card.windows
    expect(weekly).toMatchObject({
      name: "Weekly",
      limit: 24000000,
      unit: "VTC",
      resetsAt: 1796634769,
      span: 604800,
      pool: "VTC",
    })
    expect(weekly?.amount).toBeCloseTo(2696611.61, 2)
    expect(monthly).toMatchObject({ name: "Monthly", limit: 69600000, resetsAt: 1798619263, span: 2592000 })
    expect(monthly?.amount).toBeCloseTo(2696611.61, 2)
    // vti-16 is held below the card, so it keeps a row of its own
    expect(models).toEqual([
      {
        name: "gpt-6-luna",
        models: ["gpt-6-luna"],
        balance: 21303388.39,
        unit: "VTC",
        pool: "VTC",
        family: "gpt-6-luna",
      },
      { name: "qwen3.8", models: ["qwen3.8"], balance: 21358388.39, unit: "VTC", pool: "VTC", family: "qwen3.8" },
      { name: "vti-16", models: ["vti-16"], balance: 0, unit: "VTC" },
    ])
  })

  test("a key with limits of its own shows its limit and no plan", async () => {
    answer(200, {
      key: { limit_vtc: "1000", remaining_vtc: "250.5", reserved_vtc: "0", spent_vtc: "749.5" },
      models: [{ available_vtc: "250.5", id: "vti-8" }],
      object: "usage",
      unit: "VTC",
    })
    expect(await (await VtiPlugin()).auth.usage(getAuth)).toEqual({
      windows: [
        { name: "Key limit", amount: 749.5, limit: 1000, unit: "VTC", pool: "VTC" },
        { name: "vti-8", models: ["vti-8"], balance: 250.5, unit: "VTC", pool: "VTC", family: "vti-8" },
      ],
    })
  })

  test("several cards name each cycle by its card", async () => {
    const week = SONATA.plans[0]?.week
    answer(200, {
      ...SONATA,
      models: [],
      plans: [
        { name: "Sonata", week },
        { name: "Etude", week },
      ],
    })
    const card = await (await VtiPlugin()).auth.usage(getAuth)
    expect(card.plan).toBe("Sonata + Etude")
    expect(card.windows.map((w) => w.name)).toEqual(["Sonata Weekly", "Etude Weekly"])
  })

  test("a refused key marks the account for sign-in", async () => {
    answer(401, { error: { code: 401, message: "无效的 API Key", type: "authentication_error" } })
    expect(await (await VtiPlugin()).auth.usage(getAuth)).toEqual({
      error: "VTI /usage answered HTTP 401: 无效的 API Key",
      signIn: "expired",
      windows: [],
    })
  })

  test("past 12 reads a minute it fails with VTI's Retry-After", async () => {
    answer(429, { error: { code: 429, message: "查询过于频繁", type: "rate_limit_error" } }, { "retry-after": "17" })
    await expect((await VtiPlugin()).auth.usage(getAuth)).rejects.toThrow(
      "VTI /usage answered HTTP 429: 查询过于频繁; retry after 17s",
    )
  })

  test("a body that isn't VTI's usage fails instead of showing made-up figures", async () => {
    answer(200, "<html>maintenance</html>")
    await expect((await VtiPlugin()).auth.usage(getAuth)).rejects.toThrow("VTI /usage answered an unexpected body")
  })
})

describe("provider.models", () => {
  test("lists the key's chat models and leaves out image and video models, renamed or not", async () => {
    answer(200, {
      data: [
        { id: "claude-opus-5-5", display_name: "VTI Cosmos", object: "model", owned_by: "VPS.Town" },
        { id: "vti-17", display_name: "VTI Lork Video", object: "model", owned_by: "VPS.Town" },
        { id: "my-image", display_name: "VTI Lork Image", object: "model", owned_by: "VPS.Town" },
        { id: "vti-16", display_name: "VTI Lork 4.7", object: "model", owned_by: "VPS.Town" },
      ],
      object: "list",
    })
    const models = await (await VtiPlugin()).provider.models({ models: {} }, { auth: await getAuth() })
    expect(Object.keys(models)).toEqual(["claude-opus-5-5", "vti-16"])
    expect(models["claude-opus-5-5"]?.name).toBe("VTI Cosmos")
  })

  test("a refused key marks the account for sign-in", async () => {
    answer(401, { error: { code: 401, message: "无效的 API Key", type: "authentication_error" } })
    await expect((await VtiPlugin()).provider.models({ models: {} }, { auth: await getAuth() })).rejects.toMatchObject({
      signIn: "expired",
    })
  })
})
