import { GoogleGenAI, ThinkingLevel } from '@google/genai';

function getClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    throw new Error(
      'GEMINI_API_KEY is not configured. Please add your Gemini API key in Settings > Secrets.',
    );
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

const PRIMARY_MODEL = process.env.GEMINI_MODEL || 'gemini-4-hydrogen';
const FALLBACK_MODEL = 'gemini-2.5-flash';

function supportsThinkingLevel(model: string): boolean {
  return model.includes('gemini-3') || model.includes('gemini-4');
}

function isModelNotFoundError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err);
  const lower = msg.toLowerCase();
  return (
    msg.includes('404') ||
    lower.includes('not found') ||
    lower.includes('not supported') ||
    lower.includes('not available')
  );
}

export async function runToolGeneration(params: {
  systemInstruction: string;
  prompt: string;
  options?: Record<string, string>;
}): Promise<string> {
  const ai = getClient();
  const optionsSummary =
    params.options && Object.keys(params.options).length > 0
      ? `\n\nUser Preferences:\n${Object.entries(params.options)
          .map(([k, v]) => `- ${k}: ${v}`)
          .join('\n')}`
      : '';

  const invoke = async (model: string) =>
    ai.models.generateContent({
      model,
      contents: `${params.prompt}${optionsSummary}`,
      config: {
        systemInstruction: params.systemInstruction,
        ...(supportsThinkingLevel(model)
          ? { thinkingConfig: { thinkingLevel: ThinkingLevel.LOW } }
          : {}),
      },
    });

  let response;
  try {
    response = await invoke(PRIMARY_MODEL);
  } catch (err) {
    if (PRIMARY_MODEL !== FALLBACK_MODEL && isModelNotFoundError(err)) {
      response = await invoke(FALLBACK_MODEL);
    } else {
      throw err;
    }
  }

  const text = response.text;
  if (!text) {
    throw new Error('The AI model returned an empty response. Please try refining your prompt.');
  }
  return text;
}

export async function runChatTurn(params: {
  history: Array<{ role: 'user' | 'assistant'; content: string }>;
  message: string;
  onChunk?: (text: string) => void;
}): Promise<string> {
  const ai = getClient();
  const transcript = params.history
    .slice(-10)
    .map((m) => `${m.role === 'user' ? 'User' : 'Assistant'}: ${m.content}`)
    .join('\n\n');

  const fullPrompt = transcript
    ? `Previous conversation:\n${transcript}\n\nUser: ${params.message}`
    : params.message;

  if (params.onChunk) {
    const invokeStream = async (model: string) => {
      const stream = await ai.models.generateContentStream({
        model,
        contents: fullPrompt,
        config: {
          systemInstruction:
            'You are AI Tool Hub Assistant — helpful, concise, accurate, and formatting responses cleanly in Markdown.',
          ...(supportsThinkingLevel(model)
            ? { thinkingConfig: { thinkingLevel: ThinkingLevel.LOW } }
            : {}),
        },
      });
      let fullText = '';
      for await (const chunk of stream) {
        const piece = chunk.text ?? '';
        if (piece) {
          fullText += piece;
          params.onChunk?.(piece);
        }
      }
      return fullText;
    };

    try {
      return await invokeStream(PRIMARY_MODEL);
    } catch (err) {
      if (PRIMARY_MODEL !== FALLBACK_MODEL && isModelNotFoundError(err)) {
        return await invokeStream(FALLBACK_MODEL);
      }
      throw err;
    }
  }

  const invoke = async (model: string) =>
    ai.models.generateContent({
      model,
      contents: fullPrompt,
      config: {
        systemInstruction:
          'You are AI Tool Hub Assistant — helpful, concise, accurate, and formatting responses cleanly in Markdown.',
        ...(supportsThinkingLevel(model)
          ? { thinkingConfig: { thinkingLevel: ThinkingLevel.LOW } }
          : {}),
      },
    });

  let response;
  try {
    response = await invoke(PRIMARY_MODEL);
  } catch (err) {
    if (PRIMARY_MODEL !== FALLBACK_MODEL && isModelNotFoundError(err)) {
      response = await invoke(FALLBACK_MODEL);
    } else {
      throw err;
    }
  }
  return response.text ?? '';
}

export async function analyzePdfWithGemini(params: {
  base64Data: string;
  fileName: string;
  question: string;
}): Promise<string> {
  const ai = getClient();
  const cleanBase64 = params.base64Data.includes(',')
    ? params.base64Data.split(',')[1]
    : params.base64Data;

  const invoke = async (model: string) =>
    ai.models.generateContent({
      model,
      contents: {
        parts: [
          {
            inlineData: {
              mimeType: 'application/pdf',
              data: cleanBase64,
            },
          },
          {
            text: `Document filename: ${params.fileName}\n\nTask / Question: ${params.question}`,
          },
        ],
      },
      config: {
        systemInstruction:
          'You are a careful PDF document analyst. Answer based on the attached PDF with clear Markdown sections and bullet points.',
        ...(supportsThinkingLevel(model)
          ? { thinkingConfig: { thinkingLevel: ThinkingLevel.LOW } }
          : {}),
      },
    });

  let response;
  try {
    response = await invoke(PRIMARY_MODEL);
  } catch (err) {
    if (PRIMARY_MODEL !== FALLBACK_MODEL && isModelNotFoundError(err)) {
      response = await invoke(FALLBACK_MODEL);
    } else {
      throw err;
    }
  }

  const text = response.text;
  if (!text) {
    throw new Error('Could not extract insights from this PDF. Please verify the PDF is valid.');
  }
  return text;
}
