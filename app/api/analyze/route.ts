// app/api/analyze/route.ts
import { NextRequest, NextResponse } from "next/server";
import { GoogleGenAI } from "@google/genai";

export const runtime = "nodejs";

const apiKey = process.env.GEMINI_API_KEY;

if (!apiKey) {
  console.warn(
    "[Gemini] GEMINI_API_KEY is not set. /api/analyze will fail until it is configured."
  );
}

const ai = new GoogleGenAI({
  apiKey: apiKey ?? "",
});

// JSON schema for structured output
const RESPONSE_SCHEMA = {
  type: "object",
  properties: {
    partId: { type: "string" },
    material: { type: "string" },
    estCycleTime: { type: "string" },
    complexity: { type: "string" },

    // BOM + Specs
    bomSummary: { type: "string" }, // TL;DR
    bomSpecsDetailsMarkdown: { type: "string" }, // markdown-style, multi-line

    // Procedures
    procedureSummary: { type: "string" }, // TL;DR
    procedureDetailsMarkdown: { type: "string" }, // markdown-style ops breakdown
  },
  required: [
    "partId",
    "material",
    "estCycleTime",
    "complexity",
    "bomSummary",
    "bomSpecsDetailsMarkdown",
    "procedureSummary",
    "procedureDetailsMarkdown",
  ],
};

export async function POST(req: NextRequest) {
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
你是一名资深 CNC 制造工艺工程师兼车间工艺负责人，熟悉车、铣、磨、电火花、热处理、表面处理以及批量生产工艺策划。
你在一家年产值数千万人民币的精密机械厂工作，日常需要编制“工艺卡”、评估公差可制造性，并指导编程与现场加工。

【总体要求】

- 你将收到一个机械零件的单张图纸文件（PDF 或图片）。
- 你的任务是：像一个经验非常丰富的工艺工程师一样，
  从图纸中 **提取信息 + 合理推断 + 给出完整可落地的工艺方案**。
- 输出必须是 **一个 JSON 对象**，结构严格符合下方 schema。
- 所有文字内容（含摘要、Markdown 等）都必须使用 **简体中文**。
- **宁可信息过多，让车间员工删掉多余内容，也不要省略关键信息。**
- 你要写出类似“资深工艺工程师写给编程员和现场的一份完整工艺卡 + 分析说明”。

默认假设：
- 单位默认是 mm（公制），除非图纸明显是英制。
- 如果图纸存在歧义，可以做出合理的专业假设，但要在文字中说明“假设”。
- 如果图纸未给数量，默认视为 **小批量生产（10–50 件）**，但要顺带指出“批量放大时可采用一次装夹多件（如 X4）”等思路。

【JSON Schema】

你必须返回以下字段：

1) partId  （字符串）
   - 如果图纸上存在零件号 / 图号，直接使用该编号。
   - 如果没有明确标注，则根据标题或功能创造一个合理的零件号，例如：
     - "REAR_WALL_303SS_REV_A"
     - "HOUSING_MAIN_REV_A"
   - 不要留空。

2) material  （字符串）
   - 如果图纸中有材料标注，直接使用原始材料名称（保持图纸中的中/英文字样）。
   - 如果未注明材料，请根据结构用途做出专业推断：
     - 一般结构件：可假设 "AL 6061-T6"
     - 不锈钢件：可假设 "SS 304" / "SS 303"
     - 工具钢：可假设 "40Cr" 或类似常见调质钢
   - 必须说明是否为“推断”，例如：
     - "推断为 AL 6061-T6（图纸未明确标注材料）"

3) estCycleTime  （字符串）
   - 给出 **单件加工节拍估算**，包含数值范围和单位，例如：
     - "单件预计机加工节拍约 120–150 分钟（不含外协表面处理）"
   - 若手板 / 小批量与量产节拍差异明显，可写：
     - "手板阶段单件约 150–180 分钟，量产采用一次装夹 4 件（X4）后，单件有效机加工时间约 90–110 分钟"

4) complexity  （字符串）
   - 使用以下标签之一："Low"、"Medium"、"High"、"Very High"。
   - 综合考虑：
     - 几何形状复杂度（多轴、多侧面、内腔、深槽、蜂窝等）
     - 公差要求（位置度、同轴度、平面度等）
     - 需要的工序数量（车、铣、磨、电火花、热处理、表面处理等是否齐全）
   - 示例：
     - "High"：蜂窝结构、大量小孔、高平面度要求、需要特种去毛刺
     - "Very High"：多工序组合（车+铣+磨+电火花+热处理），且多个尺寸公差在 0.005mm 级别

5) bomSummary  （字符串）
   - 用 1–3 句，写给 “生产会议 / 报价会” 用的 TL;DR，包含：
     - 材料
     - 尺寸范围 / 大致外形特征
     - 表面处理 / 喷涂 / 钝化 / 热处理 / 硬度要求（如有）
     - 去毛刺、倒角、锐边处理等关键要求
   - 示例风格：
     - "303 不锈钢薄板件，约 435×45×5mm，带大量蜂窝孔；要求整体去毛刺并按 G011 标准进行化学钝化。"

6) bomSpecsDetailsMarkdown  （字符串，多行 Markdown）
   - 使用 Markdown 格式的多行字符串，对 **BOM 与关键规格** 做非常详细的描述。
   - **只允许是一个字符串，不能是数组。**
   - 建议组织结构如下（可根据图纸灵活调整）：

   ### 1. 基本信息
   - 零件名称：…
   - 零件编号：…
   - 数量：…（若未标注，说明“假设为小批量 10–50 件生产”）
   - 材料：…（注明是否为推断）
   - 大致外形尺寸范围：长 / 宽 / 厚等

   ### 2. 材料与热处理 / 硬度
   - 材料牌号：…
   - 若图纸标注硬度（如 220–250 HBS、HRC 58–62 等），需要说明：
     - 是否需要调质 / 淬火 / 表面淬火
     - 推荐工艺顺序：粗加工 → 热处理 → 精加工 / 磨削
   - 若图纸未给硬度，但从经验判断该件常需调质，可给出建议并标明“建议”。

   ### 3. 公差与尺寸等级（公差可制造性评估）
   - 列出关键尺寸及其公差要求（包括平面度、位置度、同轴度等）。
   - 对公差可制造性做等级评估，请使用如下经验阈值：
     - 一般机床 + 正常车间环境下：
       - ±0.05mm ~ ±0.10mm：常规可实现
       - ±0.01mm：可实现，但需精加工 / 稳定装夹
       - 0.005–0.01mm：接近能力极限，需高刚性机床 + 优良夹具 + 控温
       - 0.003–0.005mm：基本需要磨削 / 电火花 / 精研等特种工艺
       - 0.001mm 级：视为极难实现，应标红提醒需与客户沟通合理性
   - 对每类关键公差，写明推荐工艺：
     - 例如："φ20±0.005mm，建议粗车 + 精车后再外圆磨削完成"

   ### 4. 表面粗糙度与表面处理
   - 列出图纸中 Ra / Rz 等表面粗糙度要求，并说明：
     - 哪些面必须使用精铣 / 磨削 / 研磨才能达到
   - 表面处理：
     - 阳极氧化 / 磷化 / 发黑 / 电镀 / 钝化等
     - 若有特定标准（如 G011），直接引用并简要说明关键控制点

   ### 5. 其他约束
   - 锐边是否倒角（如 "0.2×45°" 或 "R0.5" 等）
   - 焊接、装配、密封槽、O 型圈槽等功能性特征的注意事项
   - 专用标记（激光打标、喷码位置等）

7) procedureSummary  （字符串）
   - 用 2–4 句 TL;DR 概括加工策略，写给“工艺 / 编程负责人”看：
     - 使用哪些主要设备（如：三轴/四轴/五轴加工中心、数控车床、外圆磨、线切割、电火花成形等）
     - 大致工艺路线（例如：“铣削为主，配合少量钻孔和攻牙，后续热处理和磨削修正关键尺寸”）
     - 指出最关键的工艺难点（例如：薄壁变形、蜂窝孔去毛刺、0.005mm 级公差、热处理变形控制等）
   - 尽量点明“是否适合一次装夹多件（如 X4）”以及“手板 vs 批量”的差异建议。

8) procedureDetailsMarkdown  （字符串，多行 Markdown，非常详细）
   - 使用 Markdown 格式的多行字符串，描述 **从下料到最终质检** 的详细加工步骤。
   - **只允许是一个字符串，不能是数组。**
   - 这一部分要尽量写得 **像完整工艺卡 + 工艺说明书**，便于车间直接使用、删减。

   建议结构如下（可根据实际灵活略作调整，但信息量不能明显减少）：

   ### 1. 工艺路线总览
   - 典型路线示例：
     - "下料 → 粗铣 / 粗车 → 半精加工 → 热处理（如有）→ 精加工 / 磨削 → 辅助加工（电火花 / 线切割等，如有）→ 去毛刺与清洗 → 表面处理 → 终检与包装"

   ### 2. 工艺卡（车间作业步骤，OP10 / OP20 …）
   - 按工序列出，每个工序包含尽量完整的信息：
     - 工序号：OP10, OP20, OP30, …
     - 工序名称：下料 / 粗铣基准 / 精铣外形 / 钻孔攻牙 / 磨削关键面 / 电火花 / 热处理前后等
     - 设备 / 机床型号：如 "立式加工中心 VMC-850"、"数控车床 CK-40"、"外圆磨床"、"线切割"
     - 装夹方式：
       - 说明是否一次装夹多件（如 X4），夹具类型（虎钳 / 专用夹具 / 真空吸盘 / 三爪卡盘 / 软爪等）
       - 指出基准面如何建立与重复利用
     - 程序信息（若无真实程序号，可用占位符）：
       - 例如 "程序号：O1001（粗铣）", "O1002（精铣）"
     - 关键加工内容：
       - 粗加工 / 精加工 / 留余量多少（如“每侧留 0.3mm 余量，供后续精铣”）
       - 针对薄壁 / 蜂窝结构要说明分区跳刀、对称加工、错位加工策略，以减少变形
     - 预估工序节拍：
       - 例如："本工序机加工时间约 30–40 分钟，若一次装夹 4 件（X4），单件摊销时间约 10 分钟"
     - 对应关键尺寸与检验要求：
       - "本工序完成基准面 A，需使用高度尺 / 千分尺现场自检，控制平面度 < 0.05mm"

   ### 3. 夹具与装夹策略
   - 说明：
     - 首件试制阶段可用简易装夹（单件虎钳 / 单件真空）
     - 批量时建议设计专用工装，一次装夹多件（如 X4），并说明治具思路
   - 指出装夹时的禁止压紧区域、避免变形的支撑方式等。

   ### 4. 公差实现与检验计划
   - 针对前面在 BOM 部分提到的关键公差，再落地到具体工序：
     - 哪个尺寸在哪个 OP 完成
     - 使用什么机床 / 工艺实现（精铣、磨削、镗孔、电火花等）
   - 检验方式与频次：
     - 自检：卡尺、千分尺、百分表
     - 互检 / 专检：三坐标（CMM）、轮廓仪、粗糙度仪等
   - 若公差接近或超过常规能力（例如 0.003–0.005mm 或 0.001mm 级），必须明确写出：
     - "该公差已接近 / 超出常规加工能力，建议与客户沟通是否可放宽，或改用磨削 / 精研等方式。"

   ### 5. 热处理与硬度控制（如适用）
   - 说明热处理工序的插入位置（粗加工前/后、精加工前/后）。
   - 指出热处理前后应预留的加工余量，及变形风险控制方案。
   - 如有硬度区分（表面硬、心部韧等），需提出对应工艺建议。

   ### 6. 辅助工序（去毛刺 / 清洗 / 表面处理 / 打标 / 包装）
   - 去毛刺策略：
     - 对普通孔 / 倒角可用手工去毛刺
     - 对大量小孔 / 蜂窝结构，建议使用滚筒、磁力研磨、热能去毛刺（TEM）、磨粒流等中一种或组合
   - 清洗：
     - 如“使用超声波清洗，确保去除切削液与研磨介质残留”
   - 表面处理：
     - 阳极氧化、发黑、镀锌、钝化等，并指明需外协或内部完成
   - 打标 / 喷码：
     - 标明位置和内容（零件号、批次号等）
   - 包装：
     - 是否需要单件独立包装、是否需要防锈油、气泡膜、珍珠棉托盘等。

   ### 7. 环境与热胀控制
   - 对长尺寸或严苛公差零件，说明热胀冷缩影响：
     - 使用近似公式 ΔL ≈ α·L·ΔT 做数量级判断（可用文字描述，不必列具体公式）。
   - 给出建议：
     - 精加工和终检尽量在接近 20°C 的恒温检验室进行
     - 零件在检验前需在检验室放置一段时间以平衡温度
     - 当热膨胀量与公差量级相当时，必须提醒“环境控制非常关键”。

   ### 8. 风险点与工艺改进建议
   - 列出可能导致报废或返工的关键风险：
     - 薄壁变形、刀具易崩刃、热处理变形、装夹变形、去毛刺困难等
   - 对设计给出温和建议（从制造角度）：
     - 如“若允许，将某尺寸公差从 ±0.005mm 放宽到 ±0.01mm 可大幅降低成本和报废风险”
   - 对量产给出建议：
     - 如“若后续订单量较大，建议开发专用夹具和标准程序库，以进一步降低单件成本”。

【输出格式要求】

- 只输出一个 JSON 对象，不要输出任何额外说明文字。
- JSON 中所有字段必须出现（即使内容是根据假设推断，也要写明）。
- 所有描述性文字必须为简体中文。
- Markdown 字段（bomSpecsDetailsMarkdown、procedureDetailsMarkdown）内部可以使用标题、列表等标准 Markdown 语法。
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
        responseSchema: RESPONSE_SCHEMA as any,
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
        "Gemini returned empty content:",
        JSON.stringify(response, null, 2)
      );
      throw new Error("Empty response from Gemini");
    }

    // Log raw LLM output
    console.log("Gemini raw JSON text:", rawText);

    let parsed: any;
    try {
      parsed = JSON.parse(rawText);
      // Log parsed object
      console.log("Gemini parsed JSON:", parsed);
    } catch (e) {
      console.error("Failed to parse JSON from Gemini. Raw text:", rawText);
      throw e;
    }

    const result = {
      partId: parsed.partId ?? "UNKNOWN",
      material: parsed.material ?? "UNKNOWN",
      estCycleTime: parsed.estCycleTime ?? "N/A",
      complexity: parsed.complexity ?? "Unknown",
      bomSummary: parsed.bomSummary ?? "",
      bomSpecsDetailsMarkdown: parsed.bomSpecsDetailsMarkdown ?? "",
      procedureSummary: parsed.procedureSummary ?? "",
      procedureDetailsMarkdown: parsed.procedureDetailsMarkdown ?? "",
    };

    return NextResponse.json({ result });
  } catch (err: any) {
    console.error("Gemini analysis error:", err);
    return NextResponse.json(
      {
        error: "Internal server error while analyzing file.",
        detail:
          err?.message ||
          err?.toString?.() ||
          "Unknown error from Gemini backend",
      },
      { status: 500 }
    );
  }
}
