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
    graph: {
      type: Type.OBJECT,
      description: 'If the problem involves a real-valued function or equation in a single variable x (e.g. quadratic, linear, trig, calculus derivative/integral), provide a plottable JS expression for y = f(x). For an equation like LHS = RHS, plot y = LHS - RHS so roots appear as x-intercepts. If not graphable, set expression to "".',
      properties: {
        expression: {
          type: Type.STRING,
          description: 'Safe JavaScript expression in terms of x using only standard operators and Math.* functions (e.g. "2*Math.pow(x,2) - 5*x + 3" or "Math.sin(2*x) + Math.pow(x,3)"). Empty string if not graphable.',
        },
        label: {
          type: Type.STRING,
          description: 'Short label for the plotted curve, e.g. "y = 2x^2 - 5x + 3".',
        },
        xMin: {
          type: Type.NUMBER,
          description: 'Suggested minimum x value for the viewport, e.g. -6.',
        },
        xMax: {
          type: Type.NUMBER,
          description: 'Suggested maximum x value for the viewport, e.g. 6.',
        },
      },
      required: ['expression', 'label', 'xMin', 'xMax'],
    },
  },
  required: ['recognizedProblem', 'topic', 'finalAnswer', 'steps', 'graph'],
};

const followUpSchema = {
  type: Type.OBJECT,
  properties: {
    answer: {
      type: Type.STRING,
      description: 'Clear, concise, student-friendly answer to the follow-up question in plain English.',
    },
    math: {
      type: Type.STRING,
      description: 'Optional LaTeX formula or derivation supporting the explanation (without surrounding $ signs). Empty string if not needed.',
    },
  },
  required: ['answer', 'math'],
};

const MODEL_FALLBACKS = [
  'gemini-3.5-flash',
  'gemini-3.5-flash-lite',
  'gemini-3.1-flash-lite',
];

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function isTransientOverload(err) {
  const status = err?.status || err?.code;
  const msg = String(err?.message || '');
  return (
    status === 503 ||
    status === 429 ||
    msg.includes('"code":503') ||
    msg.includes('"code":429') ||
    msg.includes('UNAVAILABLE') ||
    msg.includes('RESOURCE_EXHAUSTED') ||
    msg.includes('high demand')
  );
}

function formatFriendlyError(err, fallbackText) {
  if (isTransientOverload(err)) {
    return 'The solver server is experiencing heavy traffic right now. Please try again in a few seconds.';
  }
  const msg = String(err?.message || '');
  if (msg.trim().startsWith('{')) {
    try {
      const parsed = JSON.parse(msg);
      if (parsed?.error?.message) return parsed.error.message;
    } catch {
      // ignore parse failure
    }
  }
  return msg || fallbackText;
}

// Automatically retries on 503/429 spikes and falls back across backup models
async function generateWithFallback(ai, { contents, config }) {
  let lastError = null;

  for (const model of MODEL_FALLBACKS) {
    for (let attempt = 1; attempt <= 2; attempt++) {
      try {
        return await ai.models.generateContent({
          model,
          contents,
          config,
        });
      } catch (err) {
        lastError = err;
        console.warn(`[${model}] attempt ${attempt} failed:`, err?.status || err?.message);

        if (isTransientOverload(err)) {
          if (attempt === 1) {
            await sleep(900 + Math.floor(Math.random() * 400));
            continue;
          }
          // Move to next backup model
          break;
        }
        // Non-transient error on this model (e.g. 404): try next model immediately
        break;
      }
    }
  }

  throw lastError;
}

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

    const response = await generateWithFallback(ai, {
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
    res.status(isTransientOverload(err) ? 503 : 500).json({
      error: formatFriendlyError(err, 'Something went wrong while solving the problem.'),
    });
  }
});

// Route 3: Answer a follow-up question about the current solution
app.post('/api/followup', async (req, res) => {
  try {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey || apiKey === 'your_gemini_api_key_here') {
      return res.status(500).json({ error: 'API key is not configured.' });
    }

    const { problem, finalAnswer, steps, question, conversation = [] } = req.body || {};
    if (!question?.trim()) {
      return res.status(400).json({ error: 'Please enter a follow-up question.' });
    }

    const ai = new GoogleGenAI({ apiKey });

    const stepsSummary = Array.isArray(steps)
      ? steps.map((s, i) => `Step ${i + 1} (${s.title}): ${s.explanation} [${s.math}]`).join('\n')
      : '';

    const priorTurns = Array.isArray(conversation)
      ? conversation.slice(-6).map((m) => `Student: ${m.question}\nTutor: ${m.answer}`).join('\n')
      : '';

    const prompt =
      'You are a patient, concise math tutor answering a student follow-up question about a solved problem.\n' +
      `Problem: ${problem || ''}\n` +
      `Final Answer: ${finalAnswer || ''}\n` +
      `Steps:\n${stepsSummary}\n` +
      (priorTurns ? `\nPrevious follow-up Q&A:\n${priorTurns}\n` : '') +
      `\nStudent follow-up question: ${question.trim()}\n` +
      'Respond clearly and directly. If a formula helps, put pure LaTeX (without $ signs) in the math field.';

    const response = await generateWithFallback(ai, {
      contents: [prompt],
      config: {
        responseMimeType: 'application/json',
        responseSchema: followUpSchema,
        temperature: 0.3,
      },
    });

    res.json(JSON.parse(response.text));
  } catch (err) {
    console.error('Error answering follow-up:', err);
    res.status(isTransientOverload(err) ? 503 : 500).json({
      error: formatFriendlyError(err, 'Could not answer your follow-up question.'),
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
