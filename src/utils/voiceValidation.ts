// Voice validation utilities for AI pronunciation evaluation

export interface PronounceRequest {
  text: string;
  voice: string;
  speed: 'normal' | 'slow';
}

export interface EvaluateRequest {
  targetText: string;
  audioBase64: string;
  mimeType: string;
}

export interface ValidationResult<T> {
  ok: boolean;
  value?: T;
  error?: string;
}

export function validatePronounceRequest(body: unknown): ValidationResult<PronounceRequest> {
  if (!body || typeof body !== 'object') {
    return { ok: false, error: 'Invalid request body' };
  }

  const { text, voice, speed } = body as Record<string, unknown>;

  if (!text || typeof text !== 'string' || text.trim().length === 0) {
    return { ok: false, error: 'Text is required and must be a non-empty string' };
  }

  if (!voice || typeof voice !== 'string') {
    return { ok: false, error: 'Voice is required and must be a string' };
  }

  if (speed && speed !== 'normal' && speed !== 'slow') {
    return { ok: false, error: 'Speed must be either "normal" or "slow"' };
  }

  return {
    ok: true,
    value: {
      text: text.trim(),
      voice,
      speed: (speed as 'normal' | 'slow') || 'normal',
    },
  };
}

export function validateEvaluateRequest(body: unknown): ValidationResult<EvaluateRequest> {
  if (!body || typeof body !== 'object') {
    return { ok: false, error: 'Invalid request body' };
  }

  const { targetText, audioBase64, mimeType } = body as Record<string, unknown>;

  if (!targetText || typeof targetText !== 'string' || targetText.trim().length === 0) {
    return { ok: false, error: 'Target text is required' };
  }

  if (!audioBase64 || typeof audioBase64 !== 'string') {
    return { ok: false, error: 'Audio data is required' };
  }

  if (!mimeType || typeof mimeType !== 'string') {
    return { ok: false, error: 'MIME type is required' };
  }

  return {
    ok: true,
    value: {
      targetText: targetText.trim(),
      audioBase64,
      mimeType,
    },
  };
}

export interface EvaluationResponse {
  score: number;
  heardText: string;
  targetIpa: string;
  syllables: string;
  arabicFeedback: string;
  coachReplyEnglish: string;
  mistakes: Array<{
    segment: string;
    issueArabic: string;
    tipArabic: string;
  }>;
}

export function normalizeEvaluationResponse(raw: unknown, targetText: string): EvaluationResponse {
  if (!raw || typeof raw !== 'object') {
    return {
      score: 0,
      heardText: '(غير واضح)',
      targetIpa: '',
      syllables: '',
      arabicFeedback: 'لم نتمكن من تحليل التسجيل الصوتي',
      coachReplyEnglish: `Try saying: ${targetText}`,
      mistakes: [],
    };
  }

  const data = raw as Record<string, unknown>;

  return {
    score: typeof data.score === 'number' ? Math.round(data.score) : 0,
    heardText: typeof data.heardText === 'string' ? data.heardText : '(غير واضح)',
    targetIpa: typeof data.targetIpa === 'string' ? data.targetIpa : '',
    syllables: typeof data.syllables === 'string' ? data.syllables : '',
    arabicFeedback: typeof data.arabicFeedback === 'string' ? data.arabicFeedback : 'حاول مرة أخرى',
    coachReplyEnglish: typeof data.coachReplyEnglish === 'string' ? data.coachReplyEnglish : `Try: ${targetText}`,
    mistakes: Array.isArray(data.mistakes) ? data.mistakes : [],
  };
}
