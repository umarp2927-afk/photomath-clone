import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import multer from 'multer';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import { GoogleGenAI, Type } from '@google/genai';

// Load secret variables from backend/.env
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
dotenv.config({ path: path.join(__dirname, '.env') });

const app = express();
const PORT = process.env.PORT || 5000;

// Middleware:
// 1. cors() lets our React frontend talk to this backend during local development
// 2. express.json() lets us read JSON data sent in requests
app.use(cors());
app.use(express.json());

// Multer handles uploaded image files and keeps them in memory (RAM) instead of cluttering the disk
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024 }, // 10 MB max
  fileFilter: (_req, file, cb) => {
    if (file.mimetype.startsWith('image/')) {
      cb(null, true);
    } else {
      cb(new Error('Please upload an image file (JPG, PNG, WEBP).'));
    }
  },
});

// Structured JSON schema so the AI always returns predictable data for our React UI
const solutionSchema = {
  type: Type.OBJECT,
  properties: {
    recognizedProblem: {
      type: Type.STRING,
      description: 'The math problem extracted from the image or text, formatted in clean LaTeX (without surrounding $ signs).',
    },
    topic: {
      type: Type.STRING,
      description: 'Short math topic name, e.g. Algebra, Calculus, Trigonometry, Arithmetic.',
    },
    finalAnswer: {
      type: Type.STRING,
      description: 'The final simplified answer in clean LaTeX (without surrounding $ signs).',
    },
    steps: {
      type: Type.ARRAY,
      description: 'Clear, beginner-friendly step-by-step solution.',
      items: {
        type: Type.OBJECT,
        properties: {
          title: {
            type: Type.STRING,
            description: 'Short title for this step, e.g. "Factor the quadratic".',
          },
          explanation: {
            type: Type.STRING,
            description: 'Plain English explanation of what we are doing in this step.',
          },
          math: {
            type: Type.STRING,
            description: 'The mathematical expression for this step in clean LaTeX (without surrounding $ signs).',
          },
        },
        required: ['title', 'explanation', 'math'],
      },
    },
  },
  required: ['recognizedProblem', 'topic', 'finalAnswer', 'steps'],
};

// Route 1: Health check (lets us verify the server is alive)
app.get('/api/health', (_req, res) => {
  res.json({
    status: 'ok',
    apiKeyConfigured: Boolean(
      process.env.GEMINI_API_KEY &&
      process.env.GEMINI_API_KEY !== 'your_gemini_api_key_here'
    ),
  });
});

// Route 2: Solve a math problem from an uploaded photo OR typed text
app.post('/api/solve', upload.single('image'), async (req, res) => {
  try {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey || apiKey === 'your_gemini_api_key_here') {
      return res.status(500).json({
        error: 'GEMINI_API_KEY is not set yet. Add your free key to backend/.env and restart the server.',
      });
    }

    const problemText = req.body?.problemText?.trim();
    const imageFile = req.file;

    if (!imageFile && !problemText) {
      return res.status(400).json({
        error: 'Please upload a math photo or type a math problem.',
      });
    }

    const ai = new GoogleGenAI({ apiKey });

    const systemPrompt =
      'You are an expert, friendly math tutor like Photomath. ' +
      'Accurately read the math problem (from the image or text), solve it completely, and explain every step clearly for a student. ' +
      'For all LaTeX fields (recognizedProblem, finalAnswer, steps[].math), return pure LaTeX only — do NOT wrap them in $ or $$ symbols. ' +
      'If the image does not contain a readable math problem, explain that politely in the explanation and set finalAnswer to "\\text{Could not read problem}".';

    const contents = [];

    if (imageFile) {
      contents.push({
        inlineData: {
          mimeType: imageFile.mimetype,
          data: imageFile.buffer.toString('base64'),
        },
      });
      contents.push(
        problemText
          ? `${systemPrompt}\n\nAdditional user note: ${problemText}`
          : `${systemPrompt}\n\nSolve the math problem shown in this image.`
      );
    } else {
      contents.push(`${systemPrompt}\n\nSolve this math problem: ${problemText}`);
    }

    const response = await ai.models.generateContent({
      model: 'gemini-3.5-flash-lite',
      contents,
      config: {
        responseMimeType: 'application/json',
        responseSchema: solutionSchema,
        temperature: 0.2,
      },
    });

    const solution = JSON.parse(response.text);
    res.json(solution);
  } catch (err) {
    console.error('Error solving math problem:', err);
    res.status(500).json({
      error: err?.message || 'Something went wrong while solving the problem.',
    });
  }
});

// In production (when deployed live), serve the built React frontend from frontend/dist
const frontendDistPath = path.join(__dirname, '..', 'frontend', 'dist');
if (fs.existsSync(frontendDistPath)) {
  app.use(express.static(frontendDistPath));
  app.get('*', (_req, res) => {
    res.sendFile(path.join(frontendDistPath, 'index.html'));
  });
}

app.listen(PORT, () => {
  console.log(`MathSnap backend running at http://localhost:${PORT}`);
});
