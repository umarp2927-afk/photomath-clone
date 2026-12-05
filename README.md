# PhotoMath Clone 📐✨

An AI-powered math solver web app built with **React**, **Node.js (Express)**, and **Google Gemini Vision**.
Upload or snap a photo of any handwritten or printed math problem (or type it in) to get a clear, step-by-step solution with properly formatted math notation.

## Tech Stack
- **Frontend:** React + Vite + KaTeX (for math rendering)
- **Backend:** Node.js + Express + Multer (for image uploads)
- **AI Model:** Google Gemini (`gemini-3.5-flash-lite`)

## Project Structure
```
photomath-clone/
├── frontend/   # React UI (what the user sees)
└── backend/    # Node.js API server (talks securely to Gemini AI)
```

## Running Locally
1. Add your Gemini API key in `backend/.env`:
   ```
   GEMINI_API_KEY=your_api_key_here
   ```
2. Install dependencies:
   ```bash
   npm run install-all
   ```
3. Start the backend (Terminal 1):
   ```bash
   cd backend && npm run dev
   ```
4. Start the frontend (Terminal 2):
   ```bash
   cd frontend && npm run dev
   ```
