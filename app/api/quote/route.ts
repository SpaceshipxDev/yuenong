// app/api/quote/route.ts
import { NextRequest, NextResponse } from "next/server";
import { GoogleGenAI } from "@google/genai";

export const runtime = "nodejs";

const apiKey = process.env.GEMINI_API_KEY;

if (!apiKey) {
  console.warn(
    "[Gemini] GEMINI_API_KEY is not set. /api/quote will fail until it is configured."
  );
}

const ai = new GoogleGenAI({
  apiKey: apiKey ?? "",
});

// JSON schema for quotation output
const QUOTE_SCHEMA = {
  type: "object",
  properties: {
    quotationSummary: { type: "string" },
    priceSuggestion: {
      type: "object",
      properties: {
        recommendedUnitPriceRmb: { type: "number" },
        suggestedRangeRmb: { type: "string" },
        minimumSafePriceRmb: { type: "number" },
        confidenceLevel: {
          type: "string",
          enum: ["Low", "Medium", "High"],
        },
      },
      required: [
        "recommendedUnitPriceRmb",
        "suggestedRangeRmb",
        "minimumSafePriceRmb",
        "confidenceLevel",
      ],
    },
    costBreakdownMarkdown: { type: "string" },
    riskAndStrategyMarkdown: { type: "string" },
    notesForSalesOrQuoting: { type: "string" },
  },
  required: [
    "quotationSummary",
    "priceSuggestion",
    "costBreakdownMarkdown",
    "riskAndStrategyMarkdown",
  ],
  additionalProperties: false,
};

export async function POST(req: NextRequest) {
  if (!apiKey) {
    return NextResponse.json(
      { error: "GEMINI_API_KEY not configured" },
      { status: 500 }
    );
  }

  try {
    const formData = await req.formData();
    const file = formData.get("file") as unknown as File | null;

    if (!file || typeof (file as any).arrayBuffer !== "function") {
      return NextResponse.json(
        { error: "No valid file provided" },
        { status: 400 }
      );
    }

    const arrayBuffer = await file.arrayBuffer();
    const base64Data = Buffer.from(arrayBuffer).toString("base64");
    const mimeType =
      (file as any).type || "application/octet-stream"; // pdf + images covered

    const prompt = `
你是一名熟悉成本核算和报价策略的中国 CNC 工厂工艺+报价工程师。
你所在工厂是一家年产值约 3000 万人民币的中型 CNC 机加工厂，位于中国，有如下典型特征：
- 机床配置：常见三轴/四轴加工中心、数控车床、少量磨床和电火花，整体为中等水准
- 人工和机床小时成本在中国一线/二线城市的正x常水平
- 对于高风险公差/复杂结构，倾向于适当提价，而不是低价硬接单

你的任务：
- 输入是一张机械零件图纸（PDF 或图片）。
- 你需要从图纸中理解零件的大致尺寸、材料、公差、复杂度、工艺路线，然后推导出【报价参考】。
- 报价参考需要包括：
  - 成本结构（材料 + 机加工 + 外协 + 风险溢价）
  - 建议单价范围（人民币/件）
  - 低于多少价格属于“高风险亏本报价”
  - 风险与策略说明（高公差、薄壁、大尺寸等导致的风险）

重要原则：
- 所有金额单位默认为“人民币/元”。
- 报价是给工厂报价员和老板一个【有逻辑的参考】，而不是胡乱猜数字。
- 需要用自然语言说明“为什么”是这个价格区间——例如节拍长、设备占用高、公差难度高、外协成本高等。
- 所有说明文字必须使用简体中文。
- 严格按照给定的 JSON Schema 输出，不要增加字段。

成本估算建议（你可根据复杂度调整）：
- 机床综合成本（含人工、折旧等）可大致按区间估算：
  - 数控车床：每机床小时约 80-100 RMB
  - 三轴/四轴加工中心：每机床小时约 80-100 RMB
  - 磨床、电火花：每机床小时约 200–320 RMB
- 编程/调机成本：
  - 简单零件：约 1 小时
  - 中等复杂：约 1.5–2 小时
  - 复杂/Very High：约 2–4 小时
- 材料成本：
  - 根据体积 + 材料类型做一个“数量级正确”的估计，如信息不足要说明“粗略估算”。
- 外协（热处理、表面处理）：
  - 按常规外协单价估区间，并说明是假设值。

风险与报价策略：
- 若图纸存在：极小公差、长尺寸 + 严格平面度、薄壁、大量小孔/蜂窝、复杂热处理等情况，需要：
  - 在 riskAndStrategyMarkdown 中明确列出这些风险；
  - 在价格中增加“风险溢价”，并在说明中写出原因；
  - 提示报价工程师可以考虑：
    - 与客户沟通适当放宽公差 / 修改结构；
    - 说明此类零件交期和成本都偏高。
- 如果整体复杂度为中等，但公差和结构都在本厂能力范围内，可以给出一个正常价格区间，并适当提醒“良品率”对利润的影响。

输出格式要求：
- 严格输出一个 JSON 对象，结构符合 QUOTE_SCHEMA。
- 所有文字字段必须为简体中文。
- Markdown 字段（costBreakdownMarkdown、riskAndStrategyMarkdown）内部可以使用标题、列表等标准 Markdown 语法。
- 不要输出任何与 JSON 无关的额外文字。
`.trim();

    const response = await ai.models.generateContent({
      model: "gemini-3-pro-preview",
      contents: [
        {
          role: "user",
          parts: [
            { text: prompt },
            {
              inlineData: {
                mimeType,
                data: base64Data,
              },
            },
          ],
        },
      ],
      config: {
        responseMimeType: "application/json",
        responseSchema: QUOTE_SCHEMA as any,
      },
    });

    const candidate = response.candidates?.[0];
    const rawText =
      candidate?.content?.parts
        ?.map((p: any) => p.text || "")
        .join("")
        .trim() ?? "";

    if (!rawText) {
      console.error(
        "Gemini quote: empty content",
        JSON.stringify(response, null, 2)
      );
      throw new Error("Empty response from Gemini in /api/quote");
    }

    console.log("Gemini quote raw JSON text:", rawText);

    let parsed: any;
    try {
      parsed = JSON.parse(rawText);
      console.log("Gemini parsed quote JSON:", parsed);
    } catch (e) {
      console.error(
        "Failed to parse JSON from Gemini /api/quote. Raw text:",
        rawText
      );
      throw e;
    }

    const result = {
      quotationSummary: parsed.quotationSummary ?? "",
      priceSuggestion: {
        recommendedUnitPriceRmb:
          typeof parsed?.priceSuggestion?.recommendedUnitPriceRmb === "number"
            ? parsed.priceSuggestion.recommendedUnitPriceRmb
            : 0,
        suggestedRangeRmb:
          parsed?.priceSuggestion?.suggestedRangeRmb ?? "0–0",
        minimumSafePriceRmb:
          typeof parsed?.priceSuggestion?.minimumSafePriceRmb === "number"
            ? parsed.priceSuggestion.minimumSafePriceRmb
            : 0,
        confidenceLevel:
          parsed?.priceSuggestion?.confidenceLevel ?? "Low",
      },
      costBreakdownMarkdown: parsed.costBreakdownMarkdown ?? "",
      riskAndStrategyMarkdown: parsed.riskAndStrategyMarkdown ?? "",
      notesForSalesOrQuoting: parsed.notesForSalesOrQuoting ?? "",
    };

    return NextResponse.json({ result });
  } catch (err: any) {
    console.error("Gemini quote error:", err);
    return NextResponse.json(
      {
        error: "Internal server error while generating quotation.",
        detail:
          err?.message ||
          err?.toString?.() ||
          "Unknown error from Gemini backend",
      },
      { status: 500 }
    );
  }
}