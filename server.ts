import 'dotenv/config';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import type { Request, Response } from 'express';
import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
import {
  normalizeEvaluationResponse,
  validateEvaluateRequest,
  validatePronounceRequest,
} from './src/utils/voiceValidation.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const IS_PROD = process.env.NODE_ENV === 'production';

// Single module-scope Gemini clients (never instantiate inside request handlers).
const GEMINI_API_KEY = process.env.GEMINI_API_KEY?.trim() || '';

const ai = GEMINI_API_KEY
  ? new GoogleGenAI({
      apiKey: GEMINI_API_KEY,
      httpOptions: {
        headers: { 'User-Agent': 'aistudio-build' },
      },
    })
  : null;

// speechMetadata and speechConfig require v1beta because @google/genai 3.x defaults to v1.
const ttsAi = GEMINI_API_KEY
  ? new GoogleGenAI({
      apiKey: GEMINI_API_KEY,
      apiVersion: 'v1beta',
      httpOptions: {
        headers: { 'User-Agent': 'aistudio-build' },
      },
    })
  : null;

// Sliding-window rate limiter per IP for /api/voice/* endpoints
const RATE_WINDOW_MS = 60_000;
const RATE_MAX_REQUESTS = 30;
const ipHits = new Map<string, number[]>();

function isRateLimited(ip: string): boolean {
  const now = Date.now();
  const windowStart = now - RATE_WINDOW_MS;
  const existing = ipHits.get(ip) ?? [];
  const recent = existing.filter((ts) => ts > windowStart);

  if (recent.length >= RATE_MAX_REQUESTS) {
    ipHits.set(ip, recent);
    return true;
  }

  recent.push(now);
  ipHits.set(ip, recent);

  // Keep memory bounded if many distinct IPs connect
  if (ipHits.size > 2000) {
    for (const [key, timestamps] of ipHits.entries()) {
      if (timestamps.length === 0 || timestamps[timestamps.length - 1] <= windowStart) {
        ipHits.delete(key);
      }
    }
  }
  return false;
}

function getUpstreamErrorStatus(err: unknown): number {
  if (typeof err === 'object' && err !== null) {
    const candidate = err as { status?: unknown; code?: unknown };
    const status = typeof candidate.status === 'number' ? candidate.status : candidate.code;
    if (status === 429) return 429;
    if (status === 400 || status === 401 || status === 403) return 502;
  }
  return 502;
}

function createApp() {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '5mb' }));

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({ ok: true, voiceReady: Boolean(ai && ttsAi) });
  });

  app.post('/api/voice/pronounce', async (req: Request, res: Response) => {
    const clientIp = req.ip || req.socket.remoteAddress || 'unknown';
    if (isRateLimited(clientIp)) {
      res.status(429).json({
        error: 'تم تجاوز الحد المسموح من الطلبات الصوتية. يرجى الانتظار دقيقة والمحاولة مجدداً.',
      });
      return;
    }

    if (!ttsAi) {
      res.status(503).json({
        error: 'خدمة النطق الذكي غير مفعّلة حالياً على الخادم (مفتاح Gemini API غير مضبوط).',
      });
      return;
    }

    const parsed = validatePronounceRequest(req.body);
    if (!parsed.ok || !parsed.value) {
      res.status(400).json({ error: parsed.error });
      return;
    }

    const { text, voice, speed } = parsed.value;

    try {
      const style =
        speed === 'slow'
          ? 'Slow, crystal-clear English pronunciation teacher articulating every syllable distinctly for a language learner'
          : 'Clear, natural, articulate English pronunciation teacher';

      const response = await ttsAi.models.generateContent({
        model: 'gemini-3.8-flash-lite-tts',
        contents: [
          {
            role: 'user',
            parts: [
              {
                text,
                speechMetadata: { style },
              },
            ],
          },
        ],
        config: {
          responseModalities: ['AUDIO'],
          speechConfig: {
            voiceConfig: {
              prebuiltVoiceConfig: { voiceName: voice },
            },
          },
        },
      });

      const base64Audio =
        response.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;

      if (!base64Audio) {
        res.status(502).json({
          error: 'تعذّر توليد الصوت من نموذج النطق. يرجى المحاولة مرة أخرى.',
        });
        return;
      }

      // Gemini 3.8 unary TTS returns a complete WAV file (24kHz mono 16-bit).
      res.json({
        audioBase64: base64Audio,
        mimeType: 'audio/wav',
        voice,
        speed,
      });
    } catch (err) {
      const status = getUpstreamErrorStatus(err);
      console.error('[voice/pronounce] Gemini TTS error:', err);
      res.status(status).json({
        error:
          status === 429
            ? 'الخدمة الصوتية مزدحمة حالياً. يرجى المحاولة بعد بضع ثوانٍ.'
            : 'حدث خطأ أثناء الاتصال بخدمة النطق الذكي. حاول مرة أخرى.',
      });
    }
  });

  app.post('/api/voice/evaluate', async (req: Request, res: Response) => {
    const clientIp = req.ip || req.socket.remoteAddress || 'unknown';
    if (isRateLimited(clientIp)) {
      res.status(429).json({
        error: 'تم تجاوز الحد المسموح من الطلبات الصوتية. يرجى الانتظار دقيقة والمحاولة مجدداً.',
      });
      return;
    }

    if (!ai) {
      res.status(503).json({
        error: 'خدمة تقييم النطق الذكي غير مفعّلة حالياً على الخادم (مفتاح Gemini API غير مضبوط).',
      });
      return;
    }

    const parsed = validateEvaluateRequest(req.body);
    if (!parsed.ok || !parsed.value) {
      res.status(400).json({ error: parsed.error });
      return;
    }

    const { targetText, audioBase64, mimeType } = parsed.value;

    try {
      const prompt = [
        'You are an encouraging, accurate English pronunciation coach helping an Arabic-speaking student on David@.com.',
        `Target English word or phrase: "${targetText}".`,
        'Listen carefully to the student audio recording and evaluate their pronunciation.',
        'Rules:',
        '1. heardText: Accurately transcribe what the student actually said in English. If silent or unclear, state "(صوت غير واضح)" and give a low score.',
        '2. score: Honest integer 0-100 reflecting phonetic accuracy, vowel/consonant clarity, word stress, and completeness.',
        '3. targetIpa: Standard IPA transcription of the target English text (e.g. /ˈæl.ɡə.rɪ.ðəm/).',
        '4. syllables: Clear syllable breakdown with stressed syllable in UPPERCASE (e.g. AL-go-ri-thm).',
        '5. arabicFeedback: Concise, encouraging, actionable feedback in Modern Standard Arabic (2 sentences max).',
        '6. mistakes: Array of specific phonetic mistakes (segment in English, issueArabic explaining what sounded off, tipArabic giving mouth/tongue/breath guidance). Return empty array if score >= 92 and no notable errors.',
        '7. coachReplyEnglish: One short, warm English coaching sentence (max 18 words) repeating the target phrase naturally.',
      ].join('\n');

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: {
          parts: [
            {
              inlineData: {
                mimeType,
                data: audioBase64,
              },
            },
            { text: prompt },
          ],
        },
        config: {
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              score: { type: Type.NUMBER },
              heardText: { type: Type.STRING },
              targetIpa: { type: Type.STRING },
              syllables: { type: Type.STRING },
              arabicFeedback: { type: Type.STRING },
              coachReplyEnglish: { type: Type.STRING },
              mistakes: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    segment: { type: Type.STRING },
                    issueArabic: { type: Type.STRING },
                    tipArabic: { type: Type.STRING },
                  },
                  required: ['segment', 'issueArabic', 'tipArabic'],
                },
              },
            },
            required: [
              'score',
              'heardText',
              'targetIpa',
              'syllables',
              'arabicFeedback',
              'coachReplyEnglish',
              'mistakes',
            ],
          },
        },
      });

      const rawText = response.text?.trim();
      if (!rawText) {
        res.status(502).json({
          error: 'لم يتم استلام نتيجة تحليل من نموذج الذكاء الاصطناعي. حاول مجدداً.',
        });
        return;
      }

      const rawJson: unknown = JSON.parse(rawText);
      const evaluation = normalizeEvaluationResponse(rawJson, targetText);
      res.json(evaluation);
    } catch (err) {
      const status = getUpstreamErrorStatus(err);
      console.error('[voice/evaluate] Gemini evaluation error:', err);
      res.status(status).json({
        error:
          status === 429
            ? 'الخدمة مزدحمة حالياً. يرجى الانتظار بضع ثوانٍ ثم إعادة المحاولة.'
            : 'تعذّر تحليل التسجيل الصوتي. تأكد من وضوح الصوت وحاول مرة أخرى.',
      });
    }
  });

  // Handle JSON body-too-large cleanly
  app.use((err: unknown, _req: Request, res: Response, next: (e?: unknown) => void) => {
    if (
      typeof err === 'object' &&
      err !== null &&
      'type' in err &&
      (err as { type?: string }).type === 'entity.too.large'
    ) {
      res.status(413).json({
        error: 'حجم التسجيل الصوتي أكبر من الحد المسموح (3 ميجابايت). يرجى تسجيل مقطع أقصر.',
      });
      return;
    }
    next(err);
  });

  return app;
}

async function startServer() {
  const app = createApp();

  if (!IS_PROD) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`David@.com server running on http://0.0.0.0:${PORT} (${IS_PROD ? 'prod' : 'dev'})`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
