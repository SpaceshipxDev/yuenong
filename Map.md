This product is a CNC drawing analyzer: you upload a part drawing (PDF/image) and it gives you a BOM/spec summary, a step‑by‑step machining plan, and a pricing reference for quoting. It’s aimed at factory engineers/quoters who need fast, structured analysis from a single drawing. (page.tsx, route.ts, route.ts)

Kid‑simple, step by step (what the user sees)

You land on a dashboard with a “new part” button and a list of past parts. (page.tsx)
You click “登记新零件” to start. (page.tsx)
You drop a PDF or image onto the big upload box (or click to pick a file). (page.tsx)
You see a progress screen with little status messages while the system “analyzes.” (page.tsx)
Results appear with three tabs:
“BOM 与规格” = what it’s made of and key specs.
“加工工艺” = how to machine it.
“报价” = a price suggestion and risk notes. (page.tsx)
You can go back to the dashboard or start a new part. (page.tsx)
If something goes wrong, you see a red error message and can try again. (page.tsx)
Technical, how it works

Frontend is a Next.js client page with local state for views (DASHBOARD → UPLOAD → ANALYSIS → RESULT). (page.tsx)
When a file is selected, it sends two parallel POST requests with the same file: /api/analyze and /api/quote. (page.tsx)
The analyze API uses Gemini (@google/genai) to read the drawing and return structured JSON (partId, material, process plan, etc.) following a strict schema. (route.ts)
The quote API also uses Gemini with its own schema to return pricing, cost breakdown, and risk notes. (route.ts)
The app treats analysis as critical: if /api/analyze fails, it stops and shows an error; quote failure is non‑blocking and shows a warning. (page.tsx)
The results tab renders Markdown from the model using ReactMarkdown, and it normalizes \phi symbols for CNC notation. (page.tsx)
If there’s no AI result yet, the UI shows sample/fallback data. (page.tsx)
Export downloads a Markdown file of the analysis (label says PDF, but the file is .md). (page.tsx)
If you want, I can:

Turn this into onboarding copy inside the UI.
Add a simple “How it works” panel on the dashboard.
Fix the export label to match the Markdown download.
