import { afterEach, describe, expect, it, vi } from "vitest";
import {
  openAiLeaseReplyModel,
  restorePreferredChatModel,
} from "./openaiLeaseModel";
import type { AnalysisBrief } from "@/domain/analysisBrief";

const brief: AnalysisBrief = {
  rentCents: 120000,
  fees: [],
  depositCents: 120000,
  trueMonthlyCostCents: 120000,
  moveInCashCents: 240000,
  landlord: "Synthetic Test Homes",
  address: "123 Test St",
  verdict: { tone: "clear", headline: "Synthetic test", summary: "Test only." },
  flags: [],
  marketNote: "No comparable listings were found.",
  questions: [],
  personalCosts: null,
};

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  restorePreferredChatModel();
});

describe("OpenAI chat request compatibility (real SDK, simulated HTTP)", () => {
  it.each([
    {
      kind: "answer",
      topic: "clauses",
      answer:
        "The report does not confirm whether cats are allowed. Check the lease or ask the landlord.",
      citations: ["questions"],
    },
    { kind: "refusal", reason: "not_in_analysis" },
  ])("sends a supported strict schema and parses $kind", async (reply) => {
    vi.stubEnv("OPENAI_API_KEY", "synthetic-test-key");
    let outgoing: Record<string, unknown> | undefined;
    const fetchMock = vi.fn(async (_url: unknown, init?: RequestInit) => {
      outgoing = JSON.parse(String(init?.body));
      // Exercise the installed provider and schema serializer, not a generateObject mock.
      return new Response(
        JSON.stringify({
          id: "synthetic-completion",
          object: "chat.completion",
          created: 1700000000,
          model: "gpt-5-nano",
          choices: [
            {
              index: 0,
              message: {
                role: "assistant",
                content: JSON.stringify({ reply }),
              },
              finish_reason: "stop",
            },
          ],
          usage: { prompt_tokens: 10, completion_tokens: 10, total_tokens: 20 },
        }),
        { status: 200, headers: { "content-type": "application/json" } },
      );
    });
    vi.stubGlobal("fetch", fetchMock);
    expect(
      await openAiLeaseReplyModel().complete({
        question: "Can I bring my cat?",
        brief,
      }),
    ).toEqual(reply);
    expect(fetchMock).toHaveBeenCalledOnce();
    const format = outgoing?.response_format as {
      type: string;
      json_schema: {
        strict: boolean;
        schema: { type: string; properties: { reply: { anyOf?: unknown[] } } };
      };
    };
    expect(format.type).toBe("json_schema");
    expect(format.json_schema.strict).toBe(true);
    expect(format.json_schema.schema.type).toBe("object");
    expect(format.json_schema.schema.properties.reply.anyOf).toHaveLength(2);
    expect(JSON.stringify(format.json_schema.schema)).not.toContain('"oneOf"');
  });
});
