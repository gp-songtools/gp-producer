import type { Page, Route } from '@playwright/test';
import { blueprint, BRIEF, png, revision, story, toolStream } from './fixtures';

export interface Calls {
  anthropic: { tool: string; body: any }[];
  gemini: { kind: 'models' | 'image' | 'text'; body: any }[];
}

const CORS = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' };

/**
 * Stands in for Anthropic and Gemini. Every request is recorded so a test can check what the app sent. `anthropicFails`
 * and `imageBlocked` make the next call fail, to test the error paths.
 */
export async function mockApis(page: Page, opts: { anthropicFails?: () => boolean; imageBlocked?: () => boolean } = {}): Promise<Calls> {
  const calls: Calls = { anthropic: [], gemini: [] };
  const picture = png(160, 90, [40, 30, 90]); // 16:9

  const answer = async (route: Route, init: Parameters<Route['fulfill']>[0]) => route.fulfill({ headers: CORS, ...init });

  await page.route('https://api.anthropic.com/**', async (route) => {
    const req = route.request();
    if (req.method() === 'OPTIONS') return answer(route, { status: 204 });
    const body = JSON.parse(req.postData() ?? '{}');
    const tool = body.tools?.[0]?.name as string;
    calls.anthropic.push({ tool, body });
    if (opts.anthropicFails?.()) return answer(route, { status: 401, contentType: 'application/json', body: JSON.stringify({ type: 'error', error: { type: 'authentication_error', message: 'invalid x-api-key' } }) });
    const input = tool === 'submit_revision' ? revision : tool === 'submit_story_check' ? story : blueprint;
    return answer(route, { status: 200, contentType: 'text/event-stream', body: toolStream(tool, input) });
  });

  await page.route('https://generativelanguage.googleapis.com/**', async (route) => {
    const req = route.request();
    if (req.method() === 'OPTIONS') return answer(route, { status: 204 });
    if (req.method() === 'GET') {
      calls.gemini.push({ kind: 'models', body: null });
      return answer(route, { status: 200, contentType: 'application/json', body: JSON.stringify({ models: [{ name: 'models/gemini-nano-banana-2.1', supportedGenerationMethods: ['generateContent'] }, { name: 'models/gemini-nano-banana-3', supportedGenerationMethods: ['generateContent'] }, { name: 'models/gemini-4-hydrogen', supportedGenerationMethods: ['generateContent'] }] }) });
    }
    const body = JSON.parse(req.postData() ?? '{}');
    const wantsImage = (body.generationConfig?.responseModalities ?? []).includes('IMAGE');
    calls.gemini.push({ kind: wantsImage ? 'image' : 'text', body });
    if (wantsImage && opts.imageBlocked?.()) return answer(route, { status: 200, contentType: 'application/json', body: JSON.stringify({ candidates: [{ finishReason: 'IMAGE_SAFETY' }] }) });
    const parts = wantsImage ? [{ inlineData: { mimeType: 'image/png', data: picture.toString('base64') } }] : [{ text: `\`\`\`markdown\n${BRIEF}\n\`\`\`` }];
    return answer(route, { status: 200, contentType: 'application/json', body: JSON.stringify({ candidates: [{ content: { parts }, finishReason: 'STOP' }] }) });
  });
  return calls;
}
