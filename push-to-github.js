const fs = require('node:fs');
const path = require('node:path');

const TOKEN = process.env.GITHUB_TOKEN;
const OWNER = 'JIAOY0916';
const REPO = 'gzgc';
const BASE = 'C:\\Users\\Administrator\\my-electron-app';
const API = 'https://api.github.com';

const FILES = [
  '.github/workflows/release.yml',
  '.gitignore',
  '.npmrc',
  'README.md',
  'build.ps1',
  'forge.config.js',
  'icon.png',
  'index.html',
  'main.js',
  'package-lock.json',
  'package.json',
  'preload.js',
  'publish-release.js',
  'push-to-github.js',
  'renderer.js',
  'styles.css',
  'trigger-ci.js'
];

if (!TOKEN) {
  console.error('GITHUB_TOKEN is not set in this window.');
  process.exit(1);
}

const headers = {
  Authorization: `Bearer ${TOKEN}`,
  Accept: 'application/vnd.github+json',
  'X-GitHub-Api-Version': '2022-11-28',
  'User-Agent': 'gzgc-push-script'
};

async function gh(method, url, body) {
  const res = await fetch(API + url, {
    method,
    headers: body ? { ...headers, 'Content-Type': 'application/json' } : headers,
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

(async () => {
  console.log(`Pushing to ${OWNER}/${REPO}`);

  const repo = await gh('GET', `/repos/${OWNER}/${REPO}`);
  const BRANCH = repo.default_branch || 'main';
  console.log(`default branch: ${BRANCH}`);

  let headSha = null;
  try {
    const ref = await gh('GET', `/repos/${OWNER}/${REPO}/git/ref/heads/${BRANCH}`);
    headSha = ref.object.sha;
  } catch (e) {
    // 409 = empty repo, 404 = ref not found. Both mean "no head commit yet".
    if (e.status !== 404 && e.status !== 409) throw e;
  }

  if (!headSha) {
    console.log('repo is empty -> seeding first commit with README via Contents API');
    const readme = fs.readFileSync(path.join(BASE, 'README.md'));
    await gh('PUT', `/repos/${OWNER}/${REPO}/contents/README.md`, {
      message: 'init: first electron app',
      content: readme.toString('base64')
    });
    const ref = await gh('GET', `/repos/${OWNER}/${REPO}/git/ref/heads/${BRANCH}`);
    headSha = ref.object.sha;
    console.log(`seed commit: ${headSha.slice(0, 8)}`);
  }

  const tree = [];
  for (const f of FILES) {
    const full = path.join(BASE, f);
    if (!fs.existsSync(full)) {
      console.log(`skip (missing): ${f}`);
      continue;
    }
    const content = fs.readFileSync(full, 'utf8');
    const blob = await gh('POST', `/repos/${OWNER}/${REPO}/git/blobs`, {
      content,
      encoding: 'utf8'
    });
    tree.push({ path: f, mode: '100644', type: 'blob', sha: blob.sha });
    console.log(`blob ok: ${f}`);
  }

  const newTree = await gh('POST', `/repos/${OWNER}/${REPO}/git/trees`, { tree });
  console.log(`tree ok: ${newTree.sha.slice(0, 8)}`);

  const commit = await gh('POST', `/repos/${OWNER}/${REPO}/git/commits`, {
    message: 'add electron app source files',
    tree: newTree.sha,
    parents: [headSha]
  });
  console.log(`commit ok: ${commit.sha.slice(0, 8)}`);

  await gh('PATCH', `/repos/${OWNER}/${REPO}/git/refs/heads/${BRANCH}`, {
    sha: commit.sha,
    force: false
  });
  console.log('ref updated');

  console.log('DONE');
  console.log(`https://github.com/${OWNER}/${REPO}`);
})().catch((err) => {
  console.error('FAILED:', err.message);
  process.exit(1);
});
