"use client";

import React, {
  useState,
  useEffect,
  useRef,
  ChangeEvent,
  DragEvent,
} from "react";
import ReactMarkdown from "react-markdown";
import {
  Upload,
  ArrowRight,
  Layers,
  Activity,
  Plus,
  Search,
  Database,
  MoreHorizontal,
  Box,
  Settings,
  Download,
  ChevronRight,
} from "lucide-react";

type ViewState = "DASHBOARD" | "UPLOAD" | "ANALYSIS" | "RESULT";

interface ComponentRecord {
  id: string;
  name: string;
  material: string;
  date: string;
  status: "COMPLETE" | "PROCESSING" | "REVIEW" | "DRAFT";
  efficiency: string;
}

interface AnalysisResult {
  partId: string;
  material: string;
  estCycleTime: string;
  complexity: string;
  bomSummary: string;
  bomSpecsDetailsMarkdown: string;
  procedureSummary: string;
  procedureDetailsMarkdown: string;
}

interface QuoteResult {
  quotationSummary: string;
  priceSuggestion: {
    recommendedUnitPriceRmb: number;
    suggestedRangeRmb: string;
    minimumSafePriceRmb: number;
    confidenceLevel: "Low" | "Medium" | "High" | string;
  };
  costBreakdownMarkdown: string;
  riskAndStrategyMarkdown: string;
  notesForSalesOrQuoting?: string;
}

// --- Mock Data (dashboard history only) ---
const MOCK_HISTORY: ComponentRecord[] = [
  {
    id: "CPT-24-8801",
    name: "Housing_Main_RevB",
    material: "AL 7075-T6",
    date: "2024-03-10 09:42",
    status: "COMPLETE",
    efficiency: "94%",
  },
  {
    id: "CPT-24-8792",
    name: "Drive_Shaft_X2",
    material: "SS 304",
    date: "2024-03-09 14:15",
    status: "REVIEW",
    efficiency: "82%",
  },
  {
    id: "CPT-24-8755",
    name: "Mount_Bracket_L",
    material: "Ti-6Al-4V",
    date: "2024-03-08 11:20",
    status: "COMPLETE",
    efficiency: "98%",
  },
  {
    id: "CPT-24-8710",
    name: "Valve_Body_K4",
    material: "Brass C360",
    date: "2024-03-08 08:30",
    status: "DRAFT",
    efficiency: "-",
  },
];

// Fallback samples if Gemini returns empty
const SAMPLE_BOM_SUMMARY =
  "高等级 7075 铝棒料，关键内孔公差 ±0.005 mm。Op-20 需使用软爪/专用夹具保证同心度。按当前毛坯尺寸，原材料利用率约 85%。";

const SAMPLE_BOM_SPECS_DETAILS = `## BOM 与规格

- M-01 – 原材料 — Al 7075-T6 圆棒, 1 件 — 状态：库存  
- T-04 – 立铣刀 — 12mm 硬质合金 4 刃, 1 支 — 状态：需采购  
- T-09 – 倒角刀 — 6mm 90° 点钻, 1 支 — 状态：库存  
- F-02 – 夹具 A — 软爪夹具, 4 件一套, 1 套 — 状态：准备  
- I-01 – 车刀片 — CNMG 432, 4 片 — 状态：库存  

### 关键尺寸与公差
- 关键孔径 Ø32 H7  
- 基准面 A 平面度：0.02 mm  
- 密封面表面粗糙度：Ra 1.6  

### 后处理
- 阳极氧化：Type II 透明氧化  
- 所有锐边倒角 0.2–0.3 mm`;

const SAMPLE_PROC_SUMMARY =
  "三阶段工艺：3 轴粗加工，5 轴精加工细节，最后统一去毛刺与阳极氧化前检验。将粗车端面及外圆合并为 Op-10，可减少装夹与在制品。";

const SAMPLE_PROC_DETAILS = `010 – 端面与外圆车削  
刀具：CNMG 432  
说明：加工前端基准面，并车削外圆至 Ø45 mm。  
S: 2500  
F: 0.15  

020 – 粗铣型腔  
刀具：12 mm 立铣刀  
说明：自适应清除内部型腔，预留 1.0 mm 余量。  
S: 8000  
F: 1200  

030 – 精铣孔  
刀具：10 mm 精铣刀  
说明：圆插补加工主孔 H7 公差。  
S: 9500  
F: 800  

040 – 去毛刺  
刀具：6 mm 倒角刀  
说明：所有锐边倒角约 0.2 mm。  
S: 6000  
F: 1500`;

// --- Markdown / phi normalisation helper ---
const normalizePhiMarkdown = (text: string): string => {
  if (!text) return text;
  return text
    .replace(/\\phi/g, "φ")
    .replace(/\$/g, "")
    .replace(/\\\s+/g, " ");
};

// --- Reusable UI bits ---

const Button = ({
  children,
  onClick,
  variant = "primary",
  className = "",
  disabled = false,
}: {
  children: React.ReactNode;
  onClick?: () => void;
  variant?: "primary" | "secondary" | "outline";
  className?: string;
  disabled?: boolean;
}) => {
  const baseStyle =
    "px-5 py-2.5 text-xs font-semibold tracking-wider transition-all duration-200 border flex items-center justify-center gap-2 group";
  const variants = {
    primary:
      "bg-zinc-900 text-white border-zinc-900 hover:bg-zinc-800 disabled:bg-zinc-600 disabled:cursor-not-allowed",
    secondary:
      "bg-white text-zinc-900 border-zinc-200 hover:border-zinc-900 hover:bg-zinc-50 disabled:opacity-50 disabled:cursor-not-allowed",
    outline:
      "bg-transparent text-zinc-600 border-zinc-200 hover:text-black hover:border-zinc-400 disabled:opacity-50 disabled:cursor-not-allowed",
  };

  return (
    <button
      onClick={onClick}
      disabled={disabled}
      className={`${baseStyle} ${
        variants[variant as keyof typeof variants]
      } ${className}`}
    >
      {children}
    </button>
  );
};

const Card = ({
  title,
  subtitle,
  children,
  className = "",
  highlight = false,
}: {
  title: string;
  subtitle?: string;
  children: React.ReactNode;
  className?: string;
  highlight?: boolean;
}) => (
  <div
    className={`bg-white border ${
      highlight ? "border-orange-500 ring-1 ring-orange-500/20" : "border-zinc-200"
    } p-6 flex flex-col h-full transition-all duration-500 ${className}`}
  >
    <div className="mb-6 pb-4 border-b border-zinc-100 flex justify-between items-start">
      <div>
        <h3 className="text-[10px] font-bold text-zinc-400 uppercase tracking-widest mb-1">
          {title}
        </h3>
        {subtitle && (
          <p className="text-lg font-medium text-black tracking-tight">
            {subtitle}
          </p>
        )}
      </div>
      {highlight && <Activity className="w-4 h-4 text-orange-500" />}
    </div>
    <div className="flex-grow">{children}</div>
  </div>
);

const StatusDot = ({ status }: { status: ComponentRecord["status"] }) => {
  const colors: Record<ComponentRecord["status"], string> = {
    COMPLETE: "bg-emerald-500",
    PROCESSING: "bg-blue-500 animate-pulse",
    REVIEW: "bg-amber-500",
    DRAFT: "bg-zinc-300",
  };

  const labels: Record<ComponentRecord["status"], string> = {
    COMPLETE: "已完成",
    PROCESSING: "处理中",
    REVIEW: "待复核",
    DRAFT: "草稿",
  };

  return (
    <div className="flex items-center gap-2">
      <div className={`w-2 h-2 rounded-full ${colors[status]}`} />
      <span className="text-[10px] font-mono text-zinc-500">
        {labels[status]}
      </span>
    </div>
  );
};

// --- Main App ---

export default function App() {
  const [view, setView] = useState<ViewState>("DASHBOARD");
  const [progress, setProgress] = useState(0);
  const [activeTab, setActiveTab] = useState<"BOM" | "PROC" | "QUOTE">("BOM");
  const [dragActive, setDragActive] = useState(false);
  const [analysis, setAnalysis] = useState<AnalysisResult | null>(null);
  const [quote, setQuote] = useState<QuoteResult | null>(null);
  const [quoteError, setQuoteError] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [selectedFileName, setSelectedFileName] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // 🔹 Helper: get current result (AI or fallback)
  const getCurrentResult = (): AnalysisResult => {
    return (
      analysis || {
        partId: "A-705-X2",
        material: "AL 7075-T6",
        estCycleTime: "14m 30s",
        complexity: "High",
        bomSummary: SAMPLE_BOM_SUMMARY,
        bomSpecsDetailsMarkdown: SAMPLE_BOM_SPECS_DETAILS,
        procedureSummary: SAMPLE_PROC_SUMMARY,
        procedureDetailsMarkdown: SAMPLE_PROC_DETAILS,
      }
    );
  };

  // 🔹 Export current result as a Markdown file
  const handleExportRecord = () => {
    if (!analysis) {
      alert("当前没有 AI 分析结果可导出，请先上传并完成一次分析。");
      return;
    }

    const current = getCurrentResult();

    const normalizedBomSummary = normalizePhiMarkdown(
      current.bomSummary || SAMPLE_BOM_SUMMARY
    );
    const normalizedProcSummary = normalizePhiMarkdown(
      current.procedureSummary || SAMPLE_PROC_SUMMARY
    );
    const normalizedBomMarkdown = normalizePhiMarkdown(
      current.bomSpecsDetailsMarkdown || SAMPLE_BOM_SPECS_DETAILS
    );
    const normalizedProcMarkdown = normalizePhiMarkdown(
      current.procedureDetailsMarkdown || SAMPLE_PROC_DETAILS
    );

    const now = new Date();
    const timestamp = now.toISOString().replace(/[:.]/g, "-");
    const safeId = current.partId?.replace(/[^\w\-]+/g, "_") || "part";

    const filename = `${safeId}-mosaera-${timestamp}.md`;

    const content = [
      `# 零件工艺记录 - ${current.partId}`,
      "",
      "## 1. 基本信息",
      `- 零件编号：${current.partId}`,
      `- 材料：${current.material}`,
      `- 预计单件节拍：${current.estCycleTime}`,
      `- 复杂度：${current.complexity}`,
      "",
      "## 2. BOM 概要",
      "",
      normalizedBomSummary,
      "",
      "## 3. BOM 与规格明细（Markdown 原文）",
      "",
      normalizedBomMarkdown,
      "",
      "## 4. 工艺策略摘要",
      "",
      normalizedProcSummary,
      "",
      "## 5. 工序拆解与工艺卡（Markdown 原文）",
      "",
      normalizedProcMarkdown,
      "",
      "---",
      `导出时间：${now.toLocaleString()}`,
    ].join("\n");

    const blob = new Blob([content], {
      type: "text/markdown;charset=utf-8",
    });
    const url = URL.createObjectURL(blob);

    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  // Progress bar simulation when in ANALYSIS view
  useEffect(() => {
    if (view === "ANALYSIS") {
      setProgress(0);
      const interval = setInterval(() => {
        setProgress((prev) => {
          if (prev >= 100) {
            clearInterval(interval);
            return 100;
          }
          return prev + 2;
        });
      }, 40);
      return () => clearInterval(interval);
    }
  }, [view]);

  const goHome = () => {
    setView("DASHBOARD");
    setProgress(0);
    setActiveTab("BOM");
    setError(null);
  };

  const startNew = () => {
    setView("UPLOAD");
    setProgress(0);
    setError(null);
    setAnalysis(null);
    setQuote(null);
    setQuoteError(null);
  };

  // --- Backend integration: dual call (analyze + quote) ---

  const startAnalysisForFile = async (file: File) => {
    setSelectedFileName(file.name);
    setAnalysis(null);
    setQuote(null);
    setQuoteError(null);
    setError(null);
    setView("ANALYSIS");
    setActiveTab("BOM");
    setUploading(true);

    try {
      const formDataAnalyze = new FormData();
      formDataAnalyze.append("file", file);

      const formDataQuote = new FormData();
      formDataQuote.append("file", file);

      const [resAnalyze, resQuote] = await Promise.all([
        fetch("/api/analyze", {
          method: "POST",
          body: formDataAnalyze,
        }),
        fetch("/api/quote", {
          method: "POST",
          body: formDataQuote,
        }),
      ]);

      // Handle analyze result (critical)
      if (!resAnalyze.ok) {
        let detail = "Unknown error";
        try {
          const errJson = await resAnalyze.json();
          detail = errJson.detail || errJson.error || detail;
        } catch {
          // ignore
        }
        setError(detail);
        setView("UPLOAD");
        return;
      }

      const dataAnalyze = await resAnalyze.json();
      setAnalysis(dataAnalyze.result as AnalysisResult);
      setView("RESULT");
      setProgress(100);

      // Handle quote result (non-critical)
      if (resQuote.ok) {
        const dataQuote = await resQuote.json();
        setQuote(dataQuote.result as QuoteResult);
      } else {
        let qDetail = "报价服务错误";
        try {
          const qErr = await resQuote.json();
          qDetail = qErr.detail || qErr.error || qDetail;
        } catch {
          // ignore
        }
        setQuoteError(qDetail);
      }
    } catch (err: any) {
      console.error("Upload/analysis error:", err);
      setError(err?.message || "Network error talking to后台");
      setView("UPLOAD");
    } finally {
      setUploading(false);
    }
  };

  const handleFileInputChange = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    void startAnalysisForFile(file);
  };

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setDragActive(false);
    const file = e.dataTransfer.files?.[0];
    if (!file) return;
    void startAnalysisForFile(file);
  };

  const handleBrowseClick = () => {
    fileInputRef.current?.click();
  };

  // --- Views ---

  const renderDashboard = () => (
    <div className="animate-in fade-in duration-500 space-y-8">
      {/* Dashboard Header / Stats */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <div className="bg-zinc-900 text-white p-6 border border-zinc-900">
          <div className="flex items-start justify-between mb-8">
            <div className="p-2 bg-zinc-800 rounded-sm">
              <Database className="w-4 h-4 text-zinc-400" />
            </div>
            <span className="text-[10px] font-mono uppercase text-zinc-500 tracking-widest">
              系统状态
            </span>
          </div>
          <div className="text-3xl font-light tracking-tight mb-2">在线</div>
          <div className="text-xs text-zinc-500 font-mono">
            所有服务正常运行
          </div>
        </div>

        <div className="bg-white p-6 border border-zinc-200">
          <div className="flex items-start justify-between mb-8">
            <div className="p-2 bg-zinc-50 rounded-sm">
              <Activity className="w-4 h-4 text-zinc-400" />
            </div>
            <span className="text-[10px] font-mono uppercase text-zinc-400 tracking-widest">
              产能
            </span>
          </div>
          <div className="text-3xl font-light tracking-tight mb-2 text-zinc-900">
            24 <span className="text-sm text-zinc-400">件/小时</span>
          </div>
          <div className="text-xs text-zinc-400 font-mono">
            较上一班次 +12%
          </div>
        </div>

        <button
          onClick={startNew}
          className="group bg-orange-500 hover:bg-orange-600 transition-all p-6 border border-orange-600 flex flex-col justify-between text-left relative overflow-hidden"
        >
          <div className="absolute right-0 bottom-0 opacity-10 transform translate-x-4 translate-y-4 group-hover:scale-110 transition-transform">
            <Plus className="w-32 h-32 text-white" />
          </div>
          <div className="flex items-start justify-between mb-8 relative z-10">
            <div className="p-2 bg-white/20 rounded-sm text-white">
              <Plus className="w-4 h-4" />
            </div>
            <span className="text-[10px] font-mono uppercase text-white/80 tracking-widest">
              动作
            </span>
          </div>
          <div className="relative z-10">
            <div className="text-2xl font-medium tracking-tight mb-2 text-white">
              登记新零件
            </div>
            <div className="text-xs text-white/70 font-mono">
              启动新的几何分析
            </div>
          </div>
        </button>
      </div>

      {/* Component Registry Table */}
      <div className="bg-white border border-zinc-200">
        <div className="px-6 py-4 border-b border-zinc-200 flex justify-between items-center bg-zinc-50/50">
          <h2 className="text-xs font-bold uppercase tracking-widest text-zinc-500 flex items-center gap-2">
            <Layers className="w-4 h-4" />
            零件记录
          </h2>
          <div className="flex items-center gap-2">
            <div className="relative">
              <Search className="w-3 h-3 absolute left-3 top-1/2 -translate-y-1/2 text-zinc-400" />
              <input
                type="text"
                placeholder="搜索编号…"
                className="pl-8 pr-4 py-2 text-xs bg-white border border-zinc-200 focus:outline-none focus:border-zinc-400 transition-colors w-48"
              />
            </div>
            <Button variant="secondary" className="!py-2 !px-4">
              筛选
            </Button>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-zinc-200 text-[10px] uppercase text-zinc-400 font-medium tracking-wider bg-zinc-50">
                <th className="px-6 py-4 font-mono">编号</th>
                <th className="px-6 py-4">零件名称</th>
                <th className="px-6 py-4">材料</th>
                <th className="px-6 py-4">时间</th>
                <th className="px-6 py-4">状态</th>
                <th className="px-6 py-4 text-right">操作</th>
              </tr>
            </thead>
            <tbody className="text-xs font-mono">
              {MOCK_HISTORY.map((item) => (
                <tr
                  key={item.id}
                  onClick={() => setView("RESULT")}
                  className="group border-b border-zinc-100 hover:bg-zinc-50 cursor-pointer transition-colors"
                >
                  <td className="px-6 py-5 text-zinc-500 group-hover:text-zinc-900 transition-colors font-medium">
                    {item.id}
                  </td>
                  <td className="px-6 py-5 font-sans text-zinc-900 font-medium">
                    {item.name}
                  </td>
                  <td className="px-6 py-5 text-zinc-500">
                    {item.material}
                  </td>
                  <td className="px-6 py-5 text-zinc-400">{item.date}</td>
                  <td className="px-6 py-5">
                    <StatusDot status={item.status} />
                  </td>
                  <td className="px-6 py-5 text-right">
                    <MoreHorizontal className="w-4 h-4 text-zinc-300 ml-auto hover:text-zinc-600" />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="px-6 py-3 border-t border-zinc-200 bg-zinc-50 flex justify-between items-center text-[10px] text-zinc-400 uppercase tracking-wider">
          <span>显示 4 / 128 条记录</span>
          <div className="flex gap-4">
            <button className="hover:text-zinc-900">上一页</button>
            <button className="hover:text-zinc-900">下一页</button>
          </div>
        </div>
      </div>
    </div>
  );

  const renderUpload = () => (
    <div className="flex flex-col items-center h-full min-h-[60vh] max-w-4xl mx-auto animate-in fade-in duration-700 pt-12">
      <div className="w-full mb-8 flex items-start justify-between border-b border-zinc-200 pb-6">
        <div>
          <h2 className="text-xl font-medium tracking-tight text-zinc-900">
            新建零件
          </h2>
          <p className="text-sm text-zinc-500 font-mono mt-1">
            初始化分析流程
          </p>
          {selectedFileName && (
            <p className="text-xs text-zinc-400 font-mono mt-2">
              已选择文件：{selectedFileName}
            </p>
          )}
        </div>
        <Button
          variant="secondary"
          onClick={goHome}
          className="!py-2 !border-zinc-300"
        >
          取消
        </Button>
      </div>

      <input
        ref={fileInputRef}
        type="file"
        className="hidden"
        onChange={handleFileInputChange}
        accept="application/pdf,image/*"
      />

      <div
        className={`w-full aspect-video border-2 border-dashed transition-all duration-300 flex flex-col items-center justify-center p-12 cursor-pointer bg-white relative overflow-hidden group
          ${
            dragActive
              ? "border-zinc-900 bg-zinc-50"
              : "border-zinc-200 hover:border-zinc-300"
          }`}
        onDragOver={(e) => {
          e.preventDefault();
          setDragActive(true);
        }}
        onDragLeave={() => setDragActive(false)}
        onDrop={handleDrop}
        onClick={handleBrowseClick}
      >
        {/* Grid Background inside Drop Zone */}
        <div className="absolute inset-0 bg-[linear-gradient(to_right,#80808012_1px,transparent_1px),linear-gradient(to_bottom,#80808012_1px,transparent_1px)] bg-[size:40px_40px]" />

        <div className="z-10 bg-white p-4 rounded-full shadow-sm mb-6 border border-zinc-100 group-hover:scale-105 transition-transform duration-300">
          <Upload className="w-6 h-6 text-zinc-800" />
        </div>
        <h2 className="z-10 text-xl font-bold text-zinc-900 mb-2 tracking-tight">
          拖拽图纸文件到此处
        </h2>
        <p className="z-10 text-zinc-500 text-sm mb-8 text-center max-w-sm">
          支持 PDF 以及常见图片格式（JPG、PNG、TIFF）。<br />
          AI 将自动分析几何与可制造性，并生成报价参考。
        </p>
        <Button
          variant="primary"
          className="z-10 !bg-zinc-900 !px-8 !py-3 !text-sm"
          disabled={uploading}
        >
          {uploading ? "上传中…" : "选择文件"}
        </Button>
      </div>

      {error && (
        <div className="mt-6 w-full text-xs font-mono text-red-600 bg-red-50 border border-red-200 px-4 py-3">
          后端错误：{error}
        </div>
      )}
    </div>
  );

  const renderAnalysis = () => (
    <div className="flex flex-col items-center justify-center h-full min-h-[60vh] max-w-lg mx-auto">
      <div className="w-full mb-8 relative">
        <div className="flex justify-between text-xs font-mono mb-2 text-zinc-500">
          <span>正在处理几何与报价</span>
          <span>{progress}%</span>
        </div>
        <div className="h-1 w-full bg-zinc-100 overflow-hidden">
          <div
            className="h-full bg-orange-500 transition-all duration-75 ease-out"
            style={{ width: `${progress}%` }}
          />
        </div>
      </div>

      <div className="space-y-3 w-full font-mono text-xs text-zinc-400">
        <div
          className={`flex items-center gap-3 transition-colors duration-300 ${
            progress > 20 ? "text-zinc-800" : ""
          }`}
        >
          <div
            className={`w-1.5 h-1.5 ${
              progress > 20 ? "bg-orange-500" : "bg-zinc-200"
            }`}
          />
          分析视图与几何特征…
        </div>
        <div
          className={`flex items-center gap-3 transition-colors duration-300 ${
            progress > 50 ? "text-zinc-800" : ""
          }`}
        >
          <div
            className={`w-1.5 h-1.5 ${
              progress > 50 ? "bg-orange-500" : "bg-zinc-200"
            }`}
          />
          提取公差（GD&T）与规格…
        </div>
        <div
          className={`flex items-center gap-3 transition-colors duration-300 ${
            progress > 80 ? "text-zinc-800" : ""
          }`}
        >
          <div
            className={`w-1.5 h-1.5 ${
              progress > 80 ? "bg-orange-500" : "bg-zinc-200"
            }`}
          />
          生成 BOM / 工艺方案 与 报价参考…
        </div>
      </div>
    </div>
  );

  const renderResults = () => {
    const current = getCurrentResult();

    const normalizedBomSummary = normalizePhiMarkdown(
      current.bomSummary || SAMPLE_BOM_SUMMARY
    );
    const normalizedProcSummary = normalizePhiMarkdown(
      current.procedureSummary || SAMPLE_PROC_SUMMARY
    );

    const normalizedBomMarkdown = normalizePhiMarkdown(
      current.bomSpecsDetailsMarkdown || SAMPLE_BOM_SPECS_DETAILS
    );
    const normalizedProcMarkdown = normalizePhiMarkdown(
      current.procedureDetailsMarkdown || SAMPLE_PROC_DETAILS
    );

    return (
      <div className="animate-in slide-in-from-bottom-4 duration-700">
        <div
          className="flex items-center gap-2 mb-8 text-xs text-orange-500 font-mono uppercase tracking-wider cursor-pointer hover:text-orange-600 transition-colors"
          onClick={goHome}
        >
          <ArrowRight className="w-3 h-3 rotate-180" />
          返回零件记录
        </div>

        {/* Header Stats */}
        <div className="grid grid-cols-1 md:grid-cols-4 gap-px bg-zinc-200 border border-zinc-200 mb-12">
          {[
            { label: "零件编号", value: current.partId },
            { label: "材料", value: current.material },
            { label: "预计单件节拍", value: current.estCycleTime },
            { label: "复杂度", value: current.complexity },
          ].map((stat, i) => (
            <div key={i} className="bg-white p-6">
              <div className="text-[10px] text-zinc-400 uppercase tracking-wider mb-2 font-mono">
                {stat.label}
              </div>
              <div className="text-xl font-medium text-zinc-900 tracking-tight">
                {stat.value}
              </div>
            </div>
          ))}
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-12">
          {/* Left Sidebar / Tabs */}
          <div className="lg:col-span-3 space-y-0 border-l border-zinc-200">
            <button
              onClick={() => setActiveTab("BOM")}
              className={`w-full text-left p-4 pl-6 flex justify-between items-center transition-all duration-300 border-l-2 -ml-[1px]
              ${
                activeTab === "BOM"
                  ? "border-orange-500 text-zinc-900 bg-orange-50/10"
                  : "border-transparent text-zinc-400 hover:text-zinc-600"
              }`}
            >
              <div className="flex items-center gap-3">
                <Box className="w-4 h-4" />
                <span className="font-medium text-sm tracking-wide">
                  BOM 与规格
                </span>
              </div>
              {activeTab === "BOM" && (
                <ChevronRight className="w-4 h-4 text-orange-500" />
              )}
            </button>

            <button
              onClick={() => setActiveTab("PROC")}
              className={`w-full text-left p-4 pl-6 flex justify-between items-center transition-all duration-300 border-l-2 -ml-[1px]
              ${
                activeTab === "PROC"
                  ? "border-orange-500 text-zinc-900 bg-orange-50/10"
                  : "border-transparent text-zinc-400 hover:text-zinc-600"
              }`}
            >
              <div className="flex items-center gap-3">
                <Activity className="w-4 h-4" />
                <span className="font-medium text-sm tracking-wide">
                  加工工艺
                </span>
              </div>
              {activeTab === "PROC" && (
                <ChevronRight className="w-4 h-4 text-orange-500" />
              )}
            </button>

            <button
              onClick={() => setActiveTab("QUOTE")}
              className={`w-full text-left p-4 pl-6 flex justify-between items-center transition-all duration-300 border-l-2 -ml-[1px]
              ${
                activeTab === "QUOTE"
                  ? "border-orange-500 text-zinc-900 bg-orange-50/10"
                  : "border-transparent text-zinc-400 hover:text-zinc-600"
              }`}
            >
              <div className="flex items-center gap-3">
                <Activity className="w-4 h-4" />
                <span className="font-medium text-sm tracking-wide">报价</span>
              </div>
              {activeTab === "QUOTE" && (
                <ChevronRight className="w-4 h-4 text-orange-500" />
              )}
            </button>
          </div>

          {/* Main Content Area */}
          <div className="lg:col-span-9 min-h-[500px]">
            {activeTab === "BOM" && (
              <div className="space-y-8 animate-in fade-in zoom-in-95 duration-300">
                <Card title="概要" subtitle="材料与夹具分析" highlight>
                  <div className="flex gap-4 items-start pl-4 border-l-4 border-orange-500">
                    <p className="text-sm leading-relaxed text-zinc-600 font-mono whitespace-pre-wrap">
                      {normalizedBomSummary}
                    </p>
                  </div>
                </Card>

                <Card title="BOM 与规格明细" subtitle="生产可用 Markdown">
                  <div className="bg-zinc-50 border border-zinc-100 px-4 py-4 text-xs text-zinc-700">
                    <div className="prose prose-sm max-w-none whitespace-pre-wrap font-mono leading-relaxed">
                      <ReactMarkdown>{normalizedBomMarkdown}</ReactMarkdown>
                    </div>
                  </div>
                </Card>
              </div>
            )}

            {activeTab === "PROC" && (
              <div className="space-y-8 animate-in fade-in zoom-in-95 duration-300">
                <Card title="工艺策略" subtitle="加工逻辑" highlight>
                  <div className="flex gap-4 items-start pl-4 border-l-4 border-orange-500">
                    <p className="text-sm leading-relaxed text-zinc-600 font-mono whitespace-pre-wrap">
                      {normalizedProcSummary}
                    </p>
                  </div>
                </Card>

                <Card
                  title="工序拆解"
                  subtitle="车间作业步骤（Markdown）"
                >
                  <div className="bg-zinc-50 border border-zinc-100 px-4 py-4 text-xs text-zinc-700">
                    <div className="prose prose-sm max-w-none whitespace-pre-wrap font-mono leading-relaxed">
                      <ReactMarkdown>{normalizedProcMarkdown}</ReactMarkdown>
                    </div>
                  </div>
                </Card>
              </div>
            )}

            {activeTab === "QUOTE" && (
              <div className="space-y-8 animate-in fade-in zoom-in-95 duration-300">
                <div className="flex items-center justify-between mb-2">
                  <h2 className="text-sm font-medium text-zinc-900 tracking-wide">
                    报价参考（自动基于图纸生成）
                  </h2>
                </div>

                {!analysis && (
                  <div className="text-xs text-zinc-500 font-mono">
                    当前为示例数据。要生成真实报价，请先上传图纸并完成一次 AI 工艺分析。
                  </div>
                )}

                {quoteError && (
                  <div className="text-xs text-red-600 bg-red-50 border border-red-200 px-3 py-2 font-mono">
                    报价服务错误：{quoteError}
                  </div>
                )}

                {analysis && !quote && !quoteError && (
                  <div className="text-xs text-zinc-500 font-mono">
                    报价生成中…（与工艺分析同步触发）
                  </div>
                )}

                {quote && (
                  <>
                    <Card title="报价概要" subtitle="给老板/报价工程师看的 TL;DR" highlight>
                      <div className="space-y-3">
                        <p className="text-sm text-zinc-700 font-mono whitespace-pre-wrap">
                          {quote.quotationSummary}
                        </p>
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs text-zinc-700">
                          <div>
                            <div className="text-zinc-400 mb-1">推荐单价</div>
                            <div className="text-2xl font-semibold text-zinc-900">
                              ¥
                              {quote.priceSuggestion.recommendedUnitPriceRmb.toFixed(
                                2
                              )}
                            </div>
                          </div>
                          <div>
                            <div className="text-zinc-400 mb-1">建议报价区间</div>
                            <div className="text-lg font-medium">
                              ¥{quote.priceSuggestion.suggestedRangeRmb}/件
                            </div>
                          </div>
                          <div>
                            <div className="text-zinc-400 mb-1">安全底价与信心</div>
                            <div className="text-sm">
                              低于{" "}
                              <span className="font-semibold">
                                ¥
                                {quote.priceSuggestion.minimumSafePriceRmb.toFixed(
                                  2
                                )}
                              </span>{" "}
                              /件 风险较高
                            </div>
                            <div className="text-[11px] text-zinc-500 mt-1">
                              模型信心：{quote.priceSuggestion.confidenceLevel}
                            </div>
                          </div>
                        </div>
                      </div>
                    </Card>

                    <Card title="成本结构" subtitle="材料 / 机加工 / 外协 / 风险溢价">
                      <div className="bg-zinc-50 border border-zinc-100 px-4 py-4 text-xs text-zinc-700">
                        <div className="prose prose-sm max-w-none whitespace-pre-wrap font-mono leading-relaxed">
                          <ReactMarkdown>
                            {normalizePhiMarkdown(
                              quote.costBreakdownMarkdown || ""
                            )}
                          </ReactMarkdown>
                        </div>
                      </div>
                    </Card>

                    <Card title="风险与报价策略" subtitle="哪些单该接、该报多少">
                      <div className="bg-zinc-50 border border-zinc-100 px-4 py-4 text-xs text-zinc-700 mb-3">
                        <div className="prose prose-sm max-w-none whitespace-pre-wrap font-mono leading-relaxed">
                          <ReactMarkdown>
                            {normalizePhiMarkdown(
                              quote.riskAndStrategyMarkdown || ""
                            )}
                          </ReactMarkdown>
                        </div>
                      </div>
                      {quote.notesForSalesOrQuoting && (
                        <p className="text-[11px] text-zinc-500 font-mono">
                          给报价/业务的备注：{quote.notesForSalesOrQuoting}
                        </p>
                      )}
                    </Card>
                  </>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    );
  };

  return (
    <div className="min-h-screen bg-[#FDFDFD] text-zinc-900 font-sans selection:bg-orange-100">
      {/* Navigation Bar */}
      <nav className="sticky top-0 z-50 bg-[#FDFDFD]/90 backdrop-blur-md border-b border-zinc-200">
        <div className="max-w-7xl mx-auto px-6 h-20 flex items-center justify-between">
          <div
            className="flex items-center gap-3 cursor-pointer group"
            onClick={goHome}
          >
            <svg
              className="w-7 h-7 text-zinc-900 group-hover:text-black transition-colors"
              viewBox="0 0 24 24"
              fill="currentColor"
              xmlns="http://www.w3.org/2000/svg"
            >
              <rect x="3" y="3" width="8" height="8" rx="1" />
              <rect x="13" y="3" width="8" height="8" rx="1" />
              <rect x="3" y="13" width="8" height="8" rx="1" />
              <rect x="13" y="13" width="8" height="8" rx="1" />
            </svg>
            <span className="font-bold tracking-tight text-xl text-zinc-800 group-hover:text-black transition-colors">
              Mosaera
            </span>
          </div>

          <div className="flex items-center gap-4">
            {view === "RESULT" && (
              <>
                <Button
                  variant="outline"
                  className="hidden sm:flex"
                  onClick={handleExportRecord}
                  disabled={!analysis}
                >
                  <Download className="w-4 h-4" />
                  导出 PDF
                </Button>
              </>
            )}
            {view === "DASHBOARD" ? null : (
              <>
                {view !== "RESULT" && (
                  <div className="h-8 w-px bg-zinc-200 mx-2" />
                )}
                {view !== "UPLOAD" && (
                  <Button variant="secondary" onClick={startNew}>
                    <Plus className="w-4 h-4" />
                    新建
                  </Button>
                )}
              </>
            )}
            <div className="w-10 h-10 rounded-full bg-zinc-50 border border-zinc-200 flex items-center justify-center hover:bg-zinc-200 cursor-pointer transition-colors">
              <Settings className="w-5 h-5 text-zinc-500" />
            </div>
          </div>
        </div>
      </nav>

      {/* Main Content */}
      <main className="max-w-7xl mx-auto px-6 py-12">
        <div className="min-h-[70vh]">
          {view === "DASHBOARD" && renderDashboard()}
          {view === "UPLOAD" && renderUpload()}
          {view === "ANALYSIS" && renderAnalysis()}
          {view === "RESULT" && renderResults()}
        </div>
      </main>

      {/* Footer */}
      {(view === "DASHBOARD" || view === "UPLOAD") && (
        <footer className="border-t border-zinc-200 mt-auto bg-white">
          <div className="max-w-7xl mx-auto px-6 py-8 flex flex-col md:flex-row justify-between items-center text-xs text-zinc-400 font-mono">
            <div className="flex items-center gap-4 mb-4 md:mb-0">
              <span>系统：在线</span>
              <span className="w-1.5 h-1.5 bg-emerald-500 rounded-full animate-pulse" />
            </div>
            <div className="flex gap-8">
              <a href="#" className="hover:text-zinc-900 transition-colors">
                文档
              </a>
              <a href="#" className="hover:text-zinc-900 transition-colors">
                API
              </a>
              <a href="#" className="hover:text-zinc-900 transition-colors">
                支持
              </a>
              <span>v2.4.0-beta</span>
            </div>
          </div>
        </footer>
      )}
    </div>
  );
}