import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const currentDirectory = path.dirname(fileURLToPath(import.meta.url));
const projectRootDirectory = path.resolve(currentDirectory, '..', '..');

function parseFallbackDotenv(content) {
  const values = new Map();
  const lines = content.split(/\r?\n/u);

  for (const rawLine of lines) {
    const trimmedLine = rawLine.trim();
    if (!trimmedLine || trimmedLine.startsWith('#')) {
      continue;
    }

    const separatorIndex = trimmedLine.indexOf('=');
    if (separatorIndex <= 0) {
      continue;
    }

    const key = trimmedLine.slice(0, separatorIndex).trim();
    let value = trimmedLine.slice(separatorIndex + 1).trim();

    if (!key) {
      continue;
    }

    if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) {
      value = value.slice(1, -1);
    }

    values.set(key, value);
  }

  return values;
}

async function resolveDotenvConfig() {
  try {
    const dotenvModule = await import('dotenv');
    const candidate = dotenvModule?.config || dotenvModule?.default?.config;
    return typeof candidate === 'function' ? candidate : null;
  } catch {
    return null;
  }
}

function applyFallbackEnvFile(filePath) {
  if (!fs.existsSync(filePath)) {
    return;
  }

  const content = fs.readFileSync(filePath, 'utf8');
  const parsed = parseFallbackDotenv(content);

  for (const [key, value] of parsed.entries()) {
    if (typeof process.env[key] === 'undefined') {
      process.env[key] = value;
    }
  }
}

async function loadEnvironment() {
  const dotenvConfig = await resolveDotenvConfig();
  const candidatePaths = [
    path.join(currentDirectory, '.env.local'),
    path.join(currentDirectory, '.env'),
    path.join(projectRootDirectory, '.env.local'),
    path.join(projectRootDirectory, '.env'),
  ];

  for (const filePath of candidatePaths) {
    if (!fs.existsSync(filePath)) {
      continue;
    }

    if (dotenvConfig) {
      dotenvConfig({ path: filePath, override: false });
      continue;
    }

    applyFallbackEnvFile(filePath);
  }
}

await loadEnvironment();
