const fs = require('node:fs');
const path = require('node:path');

const TOKEN = process.env.GITHUB_TOKEN;
const OWNER = 'JIAOY0916';
const REPO = 'gzgc';
const TAG = 'v1.1.0';
const DIR = 'C:\\Users\\Administrator\\my-electron-app\\out\\make\\squirrel.windows\\x64';

const ASSETS = [
  'gzgc-1.1.0 Setup.exe',
  'gzgc-1.1.0-full.nupkg',
  'RELEASES'
];

if (!TOKEN) {
  console.error('GITHUB_TOKEN is not set in this window.');
  process.exit(1);
}

const baseHeaders = {
  Authorization: `Bearer ${TOKEN}`,
  Accept: 'application/vnd.github+json',
  'X-GitHub-Api-Version': '2022-11-28',
  'User-Agent': 'gzgc-release-script'
};

async function gh(method, url, body) {
  const res = await fetch('https://api.github.com' + url, {
    method,
    headers: body ? { ...baseHeaders, 'Content-Type': 'application/json' } : baseHeaders,
    body: body ? JSON.stringify(body) : undefined
  });
  const text = await res.text();
  if (!res.ok) {
    const err = new Error(`${method} ${url} -> ${res.status}: ${text}`);
    err.status = res.status;
    throw err;
  }
  return text ? JSON.parse(text) : null;
}

async function uploadAsset(releaseId, filePath) {
  const name = path.basename(filePath);
  const buf = fs.readFileSync(filePath);
  const mb = (buf.length / 1024 / 1024).toFixed(1);
  process.stdout.write(`uploading ${name} (${mb} MB) ... `);
  const res = await fetch(
    `https://uploads.github.com/repos/${OWNER}/${REPO}/releases/${releaseId}/assets?name=${encodeURIComponent(name)}`,
    {
      method: 'POST',
      headers: {
        ...baseHeaders,
        'Content-Type': 'application/octet-stream',
        'Content-Length': String(buf.length)
      },
      body: buf
    }
  );
  const text = await res.text();
  if (!res.ok) throw new Error(`upload ${name} -> ${res.status}: ${text}`);
  console.log('ok');
}

(async () => {
  console.log(`Creating release ${TAG} on ${OWNER}/${REPO}`);

  let release = null;
  try {
    release = await gh('GET', `/repos/${OWNER}/${REPO}/releases/tags/${TAG}`);
    console.log(`release already exists (id ${release.id}), clearing its assets`);
    for (const a of release.assets || []) {
      await gh('DELETE', `/repos/${OWNER}/${REPO}/releases/assets/${a.id}`);
      console.log(`removed asset: ${a.name}`);
    }
  } catch (e) {
    if (e.status !== 404) throw e;
  }

  if (!release) {
    release = await gh('POST', `/repos/${OWNER}/${REPO}/releases`, {
      tag_name: TAG,
      name: TAG,
      draft: true,
      prerelease: false,
      body: 'Electron first app - Win32 x64'
    });
    console.log(`release created (id ${release.id})`);
  }

  for (const f of ASSETS) {
    const full = path.join(DIR, f);
    if (!fs.existsSync(full)) {
      console.log(`skip (missing): ${f}`);
      continue;
    }
    await uploadAsset(release.id, full);
  }

  console.log('DONE');
  console.log(`https://github.com/${OWNER}/${REPO}/releases`);
})().catch((err) => {
  console.error('FAILED:', err.message);
  process.exit(1);
});
