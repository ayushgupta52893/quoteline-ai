# QuoteLine AI - Workspace Rules

## Security & Credentials
- NEVER hardcode GEMINI_API_KEY or any secret inside frontend/ or committed files.
- Load GEMINI_API_KEY strictly from backend/.env via python-dotenv or os.environ.
- Never print or echo environment secrets to logs or chat output.

## Architecture & Stack
- Backend: Python FastAPI in /backend using the official google-genai SDK (from google import genai).
- Use native Google Search Grounding (tools=[{"google_search": {}}]) for live client intelligence.
- Frontend: Next.js (App Router) + TypeScript + Tailwind CSS in /frontend.

## Mandatory Verification Before Finishing Any Phase
- Run npm run build inside /frontend with zero TypeScript or ESLint errors.
- Start FastAPI in /backend and confirm /docs loads cleanly with zero startup errors.
- Verify all four binary export routes (.docx, .xlsx, .pptx, .pdf) return valid non-empty files.

## Live Dev Workflow
- Whenever you add a package to backend/requirements.txt or frontend/package.json, run `pip install -r backend/requirements.txt` or `npm install` in /frontend automatically BEFORE modifying code that imports it.
- Prefer built-in libraries or inline SVG/Canvas over adding new third-party packages when possible.