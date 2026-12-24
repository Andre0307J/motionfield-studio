import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

function loadEnvFile(envPath) {
  if (!fs.existsSync(envPath)) return false;
  const content = fs.readFileSync(envPath, 'utf8');
  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    const cleaned = line.startsWith('export ') ? line.slice(7).trim() : line;
    const eqIdx = cleaned.indexOf('=');
    if (eqIdx === -1) continue;
    const key = cleaned.slice(0, eqIdx).trim();
    if (!key || !/^[A-Za-z_][A-Za-z0-9_]*$/.test(key)) continue;
    let value = cleaned.slice(eqIdx + 1).trim();
    if (
      value.length >= 2 &&
      ((value.startsWith('"') && value.endsWith('"')) ||
        (value.startsWith("'") && value.endsWith("'")))
    ) {
      value = value.slice(1, -1);
    }
    if (value && process.env[key] === undefined) {
      process.env[key] = value;
    }
  }
  return true;
}

const loadedEnvFile = loadEnvFile(path.join(__dirname, '.env'));
const PORT = Number(process.env.PORT || 4173);

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.webm': 'video/webm',
  '.mp4': 'video/mp4',
};

const FAL_MODELS = {
  'kling-4': 'fal-ai/kling-video/v2.1/standard/image-to-video',
  'seedance-2': 'fal-ai/bytedance/seedance/v1/pro/image-to-video',
  'wan-3': 'fal-ai/wan/v2.2-a14b/image-to-video',
};

function sendJson(res, status, data) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' });
  res.end(JSON.stringify(data));
}

function readBody(req, limitBytes = 25 * 1024 * 1024) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let total = 0;
    req.on('data', (chunk) => {
      total += chunk.length;
      if (total > limitBytes) {
        req.destroy();
        reject(new Error('Payload too large'));
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      try {
        const raw = Buffer.concat(chunks).toString('utf8');
        resolve(raw ? JSON.parse(raw) : {});
      } catch (err) {
        reject(new Error('Invalid JSON body'));
      }
    });
    req.on('error', reject);
  });
}

function getProviderKeys(bodyKeys = {}) {
  return {
    fal: bodyKeys.fal || process.env.FAL_KEY || '',
    gemini: bodyKeys.gemini || process.env.GEMINI_API_KEY || '',
  };
}

async function handleApi(req, res, url) {
  if (req.method === 'GET' && url.pathname === '/api/health') {
    return sendJson(res, 200, {
      ok: true,
      engine: 'MotionField Studio Server',
      providers: {
        instant: true,
        fal: Boolean(process.env.FAL_KEY),
        gemini: Boolean(process.env.GEMINI_API_KEY),
      },
    });
  }

  if (req.method === 'POST' && url.pathname === '/api/generate') {
    const body = await readBody(req);
    const { model, prompt, imageDataUrl, aspectRatio = '16:9', duration = 5, apiKeys = {} } = body;
    const keys = getProviderKeys(apiKeys);

    if (!prompt && !imageDataUrl) {
      return sendJson(res, 400, { error: 'Provide a prompt or an image.' });
    }

    // Google Veo via Gemini API (long-running predictLongRunning endpoint)
    if (model === 'veo-3') {
      if (!keys.gemini) {
        return sendJson(res, 400, {
          error: 'GEMINI_API_KEY is not configured. Add it in API Settings or run `GEMINI_API_KEY=... node server.mjs`.',
        });
      }
      const instance = { prompt: prompt || 'Cinematic slow dolly shot, natural lighting.' };
      if (imageDataUrl && imageDataUrl.startsWith('data:image/')) {
        const match = imageDataUrl.match(/^data:(image\/[a-zA-Z+]+);base64,(.+)$/);
        if (match) {
          instance.image = { mimeType: match[1], bytesBase64Encoded: match[2] };
        }
      }
      const apiRes = await fetch(
        'https://generativelanguage.googleapis.com/v1beta/models/veo-2.0-generate-001:predictLongRunning',
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-goog-api-key': keys.gemini,
          },
          body: JSON.stringify({
            instances: [instance],
            parameters: {
              aspectRatio: aspectRatio === '9:16' ? '9:16' : '16:9',
              durationSeconds: Math.min(8, Math.max(5, Number(duration) || 5)),
            },
          }),
        }
      );
      const data = await apiRes.json().catch(() => ({}));
      if (!apiRes.ok) {
        return sendJson(res, apiRes.status, {
          error: data.error?.message || `Gemini Veo request failed (${apiRes.status})`,
        });
      }
      return sendJson(res, 200, {
        provider: 'gemini',
        jobId: data.name,
        status: 'IN_QUEUE',
      });
    }

    // fal.ai Queue API (Kling / Seedance / Wan)
    const falSlug = FAL_MODELS[model];
    if (falSlug) {
      if (!keys.fal) {
        return sendJson(res, 400, {
          error: 'FAL_KEY is not configured. Add your fal.ai key in API Settings or run `FAL_KEY=... node server.mjs`.',
        });
      }
      const payload = {
        prompt: prompt || 'Cinematic camera movement, ultra-detailed film frame.',
        aspect_ratio: aspectRatio,
        duration: String(duration >= 8 ? 10 : 5),
      };
      if (imageDataUrl) {
        payload.image_url = imageDataUrl;
      }
      const apiRes = await fetch(`https://queue.fal.run/${falSlug}`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Key ${keys.fal}`,
        },
        body: JSON.stringify(payload),
      });
      const data = await apiRes.json().catch(() => ({}));
      if (!apiRes.ok) {
        return sendJson(res, apiRes.status, {
          error: data.detail || data.message || `fal.ai request failed (${apiRes.status})`,
        });
      }
      return sendJson(res, 200, {
        provider: 'fal',
        jobId: data.request_id,
        statusUrl: data.status_url,
        responseUrl: data.response_url,
        status: data.status || 'IN_QUEUE',
      });
    }

    return sendJson(res, 400, { error: `Unknown external model: ${model}` });
  }

  if (req.method === 'POST' && url.pathname === '/api/status') {
    const body = await readBody(req);
    const { provider, jobId, statusUrl, responseUrl, apiKeys = {} } = body;
    const keys = getProviderKeys(apiKeys);

    if (provider === 'gemini') {
      if (!keys.gemini || !jobId) {
        return sendJson(res, 400, { error: 'Missing Gemini key or operation ID.' });
      }
      const apiRes = await fetch(`https://generativelanguage.googleapis.com/v1beta/${jobId}`, {
        headers: { 'x-goog-api-key': keys.gemini },
      });
      const data = await apiRes.json().catch(() => ({}));
      if (!apiRes.ok) {
        return sendJson(res, apiRes.status, { error: data.error?.message || 'Status check failed' });
      }
      if (!data.done) {
        return sendJson(res, 200, { status: 'IN_PROGRESS' });
      }
      const videoUri =
        data.response?.generateVideoResponse?.generatedSamples?.[0]?.video?.uri || null;
      if (!videoUri) {
        return sendJson(res, 200, {
          status: 'FAILED',
          error: data.error?.message || 'No video returned by provider.',
        });
      }
      return sendJson(res, 200, { status: 'COMPLETED', videoUrl: videoUri });
    }

    if (provider === 'fal') {
      if (!keys.fal || !statusUrl) {
        return sendJson(res, 400, { error: 'Missing fal.ai key or status URL.' });
      }
      // Restrict outbound polling to fal.run host
      const parsedStatus = new URL(statusUrl);
      if (parsedStatus.hostname !== 'queue.fal.run') {
        return sendJson(res, 400, { error: 'Invalid status host.' });
      }
      const apiRes = await fetch(statusUrl, {
        headers: { Authorization: `Key ${keys.fal}` },
      });
      const statusData = await apiRes.json().catch(() => ({}));
      if (statusData.status === 'COMPLETED' && responseUrl) {
        const parsedResp = new URL(responseUrl);
        if (parsedResp.hostname !== 'queue.fal.run') {
          return sendJson(res, 400, { error: 'Invalid response host.' });
        }
        const resultRes = await fetch(responseUrl, {
          headers: { Authorization: `Key ${keys.fal}` },
        });
        const resultData = await resultRes.json().catch(() => ({}));
        const videoUrl = resultData.video?.url || resultData.output?.video?.url || null;
        return sendJson(res, 200, { status: 'COMPLETED', videoUrl });
      }
      return sendJson(res, 200, { status: statusData.status || 'IN_PROGRESS' });
    }

    return sendJson(res, 400, { error: 'Unsupported provider.' });
  }

  return sendJson(res, 404, { error: 'API route not found.' });
}

const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url || '/', `http://localhost:${PORT}`);
    if (url.pathname.startsWith('/api/')) {
      return await handleApi(req, res, url);
    }

    const safeRel = path.normalize(decodeURIComponent(url.pathname === '/' ? '/index.html' : url.pathname));
    const segments = safeRel.split(path.sep).filter(Boolean);
    const hasDotSegment = segments.some((seg) => seg.startsWith('.'));
    if (safeRel.startsWith('..') || safeRel.includes('\0') || hasDotSegment) {
      res.writeHead(403);
      return res.end('Forbidden');
    }

    const filePath = path.join(__dirname, safeRel);
    if (!filePath.startsWith(__dirname + path.sep) || !fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
      res.writeHead(404);
      return res.end('Not Found');
    }

    const ext = path.extname(filePath).toLowerCase();
    res.writeHead(200, { 'Content-Type': MIME[ext] || 'application/octet-stream' });
    fs.createReadStream(filePath).pipe(res);
  } catch (err) {
    sendJson(res, 500, { error: err.message || 'Internal server error' });
  }
});

server.listen(PORT, () => {
  const configured = [
    process.env.GEMINI_API_KEY ? 'Gemini (Veo)' : null,
    process.env.FAL_KEY ? 'fal.ai' : null,
  ].filter(Boolean);
  console.log(`MotionField Studio running at http://localhost:${PORT}`);
  if (loadedEnvFile) {
    console.log(
      configured.length
        ? `Loaded .env — cloud providers ready: ${configured.join(', ')}`
        : 'Loaded .env — no API keys set yet (running local instant engine)'
    );
  } else if (configured.length) {
    console.log(`Cloud providers ready from environment: ${configured.join(', ')}`);
  }
});
