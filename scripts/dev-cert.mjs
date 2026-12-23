#!/usr/bin/env node
// Creates a self-signed HTTPS certificate for testing on a phone over Wi-Fi.
// Browsers only allow the microphone on HTTPS or localhost, and a phone
// reaches the PC by its LAN address, so plain http://<ip>:5173 can't record.
//
//   npm run cert        writes .cert/key.pem and .cert/cert.pem (git-ignored)
//
// Uses the OpenSSL that ships with Git for Windows, or one on PATH.
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync } from 'node:fs';
import { networkInterfaces } from 'node:os';
import { join } from 'node:path';

const CANDIDATES = [
  'openssl',
  'C:\\Program Files\\Git\\usr\\bin\\openssl.exe',
  'C:\\Program Files\\Git\\mingw64\\bin\\openssl.exe',
];

function findOpenssl() {
  for (const bin of CANDIDATES) {
    try {
      execFileSync(bin, ['version'], { stdio: 'ignore' });
      return bin;
    } catch {
      /* try the next one */
    }
  }
  return null;
}

const ips = Object.values(networkInterfaces())
  .flat()
  .filter((a) => a && a.family === 'IPv4' && !a.internal && !a.address.startsWith('169.254.'))
  .map((a) => a.address);

const openssl = findOpenssl();
if (!openssl) {
  console.error('OpenSSL not found. Install Git for Windows (it includes OpenSSL) or add openssl to PATH.');
  process.exit(1);
}

const dir = '.cert';
mkdirSync(dir, { recursive: true });
const san = ['DNS:localhost', 'IP:127.0.0.1', ...ips.map((ip) => `IP:${ip}`)].join(',');

// Arguments go straight to OpenSSL (no shell), so nothing is interpolated.
execFileSync(
  openssl,
  [
    'req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-sha256', '-days', '30',
    '-keyout', join(dir, 'key.pem'),
    '-out', join(dir, 'cert.pem'),
    '-subj', '/CN=SpeakSync local dev',
    '-addext', `subjectAltName=${san}`,
  ],
  { stdio: ['ignore', 'ignore', 'pipe'] }
);

if (!existsSync(join(dir, 'cert.pem'))) {
  console.error('Certificate was not created.');
  process.exit(1);
}
console.log(`Certificate written to ${dir}/ (valid 30 days) for: localhost${ips.length ? `, ${ips.join(', ')}` : ''}`);
console.log('If your Wi-Fi address changes, run "npm run cert" again.');
