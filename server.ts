import 'dotenv/config';
import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { GoogleGenAI, ThinkingLevel } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const ALLOWED_ASPECT_RATIOS = new Set([
  '1:1',
  '2:3',
  '3:2',
  '3:4',
  '4:3',
  '9:16',
  '16:9',
  '21:9',
]);

function createGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    return null;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function formatGeminiError(err: unknown): { status: number; message: string } {
  const raw = err instanceof Error ? err.message : String(err);
  if (/403|PERMISSION_DENIED|API_KEY_INVALID|401/i.test(raw)) {
    return {
      status: 403,
      message:
        'Your Gemini API key could not access this model. Please configure a valid billing-enabled API key in Settings > Secrets.',
    };
  }
  if (/429|RESOURCE_EXHAUSTED/i.test(raw)) {
    return {
      status: 429,
      message:
        'Quota limit reached for this paid model. Please select a billing-enabled API key in Settings > Secrets.',
    };
  }
  return {
    status: 500,
    message: raw || 'An unexpected Gemini API error occurred.',
  };
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '2mb' }));

  // High-Thinking Mode Endpoint (gemini-4-carbon, ThinkingLevel.HIGH, no maxOutputTokens)
  app.post('/api/gemini/think', async (req, res) => {
    const prompt = typeof req.body?.prompt === 'string' ? req.body.prompt.trim() : '';
    if (!prompt) {
      res.status(400).json({ error: 'Prompt is required.' });
      return;
    }

    const ai = createGeminiClient();
    if (!ai) {
      res.status(503).json({
        error:
          'GEMINI_API_KEY is not configured. Add a billing-enabled Gemini API key in Settings > Secrets to use High-Thinking Strategy mode.',
      });
      return;
    }

    try {
      const response = await ai.models.generateContent({
        model: 'gemini-4-carbon',
        contents: prompt,
        config: {
          systemInstruction:
            'You are a senior event operations strategist for IGNITE 2.0 (Offline Final Innovation Challenge on 14 December 2026 at AICTE IDEA Lab, P.E.S. College of Engineering, Mandya, running 8:00 AM to 6:30 PM with an 8-hour innovation sprint, Mentoring Rounds 1 & 2, Presentation Briefing, Final Evaluation 3:30–5:30 PM, and Valedictory 5:45–6:30 PM). Provide formal, crisp, directly actionable operational plans with clear headings and time-anchored guidance.',
          thinkingConfig: {
            thinkingLevel: ThinkingLevel.HIGH,
          },
        },
      });

      res.json({
        text: response.text ?? '',
        model: 'gemini-4-carbon',
      });
    } catch (err) {
      const formatted = formatGeminiError(err);
      res.status(formatted.status).json({ error: formatted.message });
    }
  });

  // Aspect-Ratio Controlled Image Generation Endpoint (gemini-nano-banana-3)
  app.post('/api/gemini/image', async (req, res) => {
    const prompt = typeof req.body?.prompt === 'string' ? req.body.prompt.trim() : '';
    const aspectRatio =
      typeof req.body?.aspectRatio === 'string' ? req.body.aspectRatio.trim() : '16:9';

    if (!prompt) {
      res.status(400).json({ error: 'Visual prompt is required.' });
      return;
    }

    if (!ALLOWED_ASPECT_RATIOS.has(aspectRatio)) {
      res.status(400).json({
        error: `Unsupported aspect ratio "${aspectRatio}". Choose one of: 1:1, 2:3, 3:2, 3:4, 4:3, 9:16, 16:9, 21:9.`,
      });
      return;
    }

    const ai = createGeminiClient();
    if (!ai) {
      res.status(503).json({
        error:
          'GEMINI_API_KEY is not configured. Add a billing-enabled Gemini API key in Settings > Secrets to generate images with Nano Banana 3.',
      });
      return;
    }

    try {
      const response = await ai.models.generateContent({
        model: 'gemini-nano-banana-3',
        contents: {
          parts: [{ text: prompt }],
        },
        config: {
          imageConfig: {
            aspectRatio,
            imageSize: '1K',
          },
        },
      });

      let imageUrl: string | null = null;
      let caption = '';

      for (const part of response.candidates?.[0]?.content?.parts ?? []) {
        if (part.thought) continue;
        if (part.inlineData?.data) {
          const mime = part.inlineData.mimeType ?? 'image/png';
          imageUrl = `data:${mime};base64,${part.inlineData.data}`;
        } else if (part.text) {
          caption += part.text;
        }
      }

      if (!imageUrl) {
        res.status(502).json({
          error: 'No image data was returned by the model. Try refining your prompt.',
        });
        return;
      }

      res.json({
        imageUrl,
        aspectRatio,
        caption: caption.trim() || undefined,
      });
    } catch (err) {
      const formatted = formatGeminiError(err);
      res.status(formatted.status).json({ error: formatted.message });
    }
  });

  // Dev vs. Production static / Vite middleware setup
  const isProd = process.env.NODE_ENV === 'production';
  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build output not found.');
      }
    });
  }

  const port = Number(process.env.PORT) || 3000;
  app.listen(port, '0.0.0.0', () => {
    console.log(`IGNITE 2.0 server listening on http://0.0.0.0:${port}`);
  });
}

startServer();
