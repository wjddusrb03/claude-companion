#!/usr/bin/env node
/**
 * Hook script: reads transcript_path from stdin, parses JSONL, sums tokens, sends to Companion.
 * Called by Claude Code's Stop hook via stdin.
 */

const fs = require('fs');
const http = require('http');

const COMPANION_PORT = 9878;

// Approximate pricing per token (USD) - based on Claude models
// Source: https://www.anthropic.com/pricing
const PRICING = {
  'claude-opus-4-6': {
    input: 15.0 / 1_000_000,
    output: 75.0 / 1_000_000,
    cache_create: 18.75 / 1_000_000,
    cache_read: 1.50 / 1_000_000,
  },
  'claude-sonnet-4-6': {
    input: 3.0 / 1_000_000,
    output: 15.0 / 1_000_000,
    cache_create: 3.75 / 1_000_000,
    cache_read: 0.30 / 1_000_000,
  },
  'claude-sonnet-4-20250514': {
    input: 3.0 / 1_000_000,
    output: 15.0 / 1_000_000,
    cache_create: 3.75 / 1_000_000,
    cache_read: 0.30 / 1_000_000,
  },
  'claude-opus-4-20250514': {
    input: 15.0 / 1_000_000,
    output: 75.0 / 1_000_000,
    cache_create: 18.75 / 1_000_000,
    cache_read: 1.50 / 1_000_000,
  },
  'claude-haiku-4-5-20251001': {
    input: 0.80 / 1_000_000,
    output: 4.0 / 1_000_000,
    cache_create: 1.0 / 1_000_000,
    cache_read: 0.08 / 1_000_000,
  },
  'claude-haiku-3-5-20241022': {
    input: 0.80 / 1_000_000,
    output: 4.0 / 1_000_000,
    cache_create: 1.0 / 1_000_000,
    cache_read: 0.08 / 1_000_000,
  },
  // Fallback default (sonnet-level pricing)
  default: {
    input: 3.0 / 1_000_000,
    output: 15.0 / 1_000_000,
    cache_create: 3.75 / 1_000_000,
    cache_read: 0.30 / 1_000_000,
  },
};

function getPricing(model) {
  if (!model) return PRICING.default;
  for (const key of Object.keys(PRICING)) {
    if (key !== 'default' && model.includes(key.split('-20')[0])) return PRICING[key];
  }
  // Try partial match
  if (model.includes('opus')) return PRICING['claude-opus-4-20250514'];
  if (model.includes('haiku')) return PRICING['claude-haiku-3-5-20241022'];
  if (model.includes('sonnet')) return PRICING['claude-sonnet-4-20250514'];
  return PRICING.default;
}

function parseTranscript(filePath) {
  const result = {
    inputTokens: 0,
    outputTokens: 0,
    cacheCreateTokens: 0,
    cacheReadTokens: 0,
    totalCostUSD: 0,
    model: 'unknown',
    requestCount: 0,
  };

  try {
    const content = fs.readFileSync(filePath, 'utf-8');
    const lines = content.split('\n').filter(l => l.trim());

    for (const line of lines) {
      try {
        const entry = JSON.parse(line);
        if (entry.type !== 'assistant' || !entry.message || !entry.message.usage) continue;

        const usage = entry.message.usage;
        const model = entry.message.model || 'unknown';
        const pricing = getPricing(model);

        result.model = model;
        result.requestCount++;

        const input = usage.input_tokens || 0;
        const output = usage.output_tokens || 0;
        const cacheCreate = usage.cache_creation_input_tokens || 0;
        const cacheRead = usage.cache_read_input_tokens || 0;

        result.inputTokens += input;
        result.outputTokens += output;
        result.cacheCreateTokens += cacheCreate;
        result.cacheReadTokens += cacheRead;

        result.totalCostUSD +=
          input * pricing.input +
          output * pricing.output +
          cacheCreate * pricing.cache_create +
          cacheRead * pricing.cache_read;
      } catch (e) {
        // Skip malformed lines
      }
    }
  } catch (e) {
    // File read error
  }

  return result;
}

function postToCompanion(data, callback) {
  const body = JSON.stringify({ type: 'usage', detail: data });
  const req = http.request({
    hostname: '127.0.0.1',
    port: COMPANION_PORT,
    path: '/event',
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(body) },
    timeout: 2000,
  }, (res) => {
    res.resume();
    res.on('end', () => { if (callback) callback(); });
  });
  req.on('error', () => { if (callback) callback(); });
  req.on('timeout', () => { req.destroy(); if (callback) callback(); });
  req.write(body);
  req.end();
}

// ─── Main: read hook input from stdin ───

let input = '';
process.stdin.setEncoding('utf-8');
process.stdin.on('data', (chunk) => { input += chunk; });
process.stdin.on('end', () => {
  try {
    const hookData = JSON.parse(input);
    const transcriptPath = hookData.transcript_path;
    if (!transcriptPath || !fs.existsSync(transcriptPath)) {
      process.exit(0);
      return;
    }
    const usage = parseTranscript(transcriptPath);
    postToCompanion(usage, () => process.exit(0));
    return; // Don't exit yet - wait for callback
  } catch (e) {
    // Silently fail - don't block Claude Code
  }
  process.exit(0);
});

// Timeout safety - don't hang
setTimeout(() => process.exit(0), 5000);
