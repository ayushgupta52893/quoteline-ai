# QuoteLine AI — Agentic Multi-Format RFQ & Proposal Engineering Studio

QuoteLine AI is an AI-enabled engineering and pre-sales proposal platform built with **FastAPI + Google Gemini (`google-genai`)** and **Next.js (App Router) + TypeScript + Tailwind CSS**.

It supports:
- **6-Stage Guided Proposal Lifecycle**: Zero-friction onboarding (`Quick` & `Full` Guided Tour + local JSON backup), adaptive 2–3 question discovery, RFQ parsing (`.pdf`, `.xlsx`, `.docx`, `.txt`, `.md`), live Google Search Grounding client intelligence with verified clickable citations, mandatory Confirm/Edit gate, pixel-faithful previews, and self-learning procedural memory.
- **Domain Rulebooks (`/backend/rulebooks/`)**:
  - `tool_design.json` (BIW Geo-Fixtures, Checking Gauges, EOAT, NAAMS, RPS 3-2-1, GD&T, Gage R&R `<= 10%`, CMM certification)
  - `robotics.json` (BIW Spot/Arc/Laser Welding, FANUC/KUKA/ABB/Yaskawa, OLP, PROFINET/EtherNet/IP, ISO 10218-2, ISO/TS 15066, ISO 13849-1 PL d/e, FAT/SAT)
  - `universal_template.json` (Hybrid Turnkey + extensible Custom Industry synthesis)
- **Native Binary Exporters**:
  - Word (`.docx` via `python-docx`)
  - Excel (`.xlsx` via `openpyxl` with real Excel formulas & conditional status fills)
  - PowerPoint (`.pptx` via `python-pptx`, 16:9 executive deck + speaker notes)
  - PDF (`.pdf` via `reportlab` with diagonal watermark & sign-off block)

---

## Local Development

### 1. Backend (`/backend`)
1. Create `backend/.env` with your Gemini API key:
   ```env
   GEMINI_API_KEY=your_key_here
   GEMINI_MODEL=gemini-3.5-flash-lite
   GEMINI_PRO_MODEL=gemini-3.5-flash-lite
   ALLOWED_ORIGINS=http://localhost:3000,http://127.0.0.1:3000
   ```
2. Install dependencies and start FastAPI:
   ```bash
   cd backend
   pip install -r requirements.txt
   uvicorn main:app --reload --port 8000
   ```
3. Verify Swagger docs at `http://localhost:8000/docs`.

### 2. Frontend (`/frontend`)
1. Configure `frontend/.env.local`:
   ```env
   NEXT_PUBLIC_API_URL=http://localhost:8000
   ```
2. Install packages and start Next.js:
   ```bash
   cd frontend
   npm install
   npm run dev
   ```
3. Open `http://localhost:3000`.

---

## Cloud Deployment

### Backend on Render
1. Push repository to GitHub (`.env` files are excluded via `.gitignore`).
2. Create a new **Web Service** on Render pointing to this repository, or apply `backend/render.yaml` (`rootDir: backend`, `buildCommand: pip install -r requirements.txt`, `startCommand: uvicorn main:app --host 0.0.0.0 --port $PORT`).
3. Add environment secrets in Render Dashboard:
   - `GEMINI_API_KEY`
   - `ALLOWED_ORIGINS` (your Vercel / Cloudflare Pages URL)
   - Optional `DATABASE_URL` (Render PostgreSQL connection string for durable persistence).

### Frontend on Vercel / Cloudflare Pages
1. Import the repository with **Root Directory** set to `frontend`.
2. Build command: `npm run build` (Output directory `.next` for Vercel, or `@cloudflare/next-on-pages` for Cloudflare).
3. Set environment variable `NEXT_PUBLIC_API_URL` to your deployed Render backend URL.
