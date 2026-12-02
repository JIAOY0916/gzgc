// 用 API 触发 GitHub Actions 的 Build and Release workflow。
// 为什么要这个脚本：发版机器打不开 github.com（网页），但 api.github.com 是通的，
// 所以用 workflow_dispatch 接口在后台触发，全程不需要打开浏览器。

const TOKEN = process.env.GITHUB_TOKEN;
const OWNER = 'JIAOY0916';
const REPO = 'gzgc';
const WORKFLOW = 'release.yml';
const REF = 'main';
const API = 'https://api.github.com';

if (!TOKEN) {
  console.error('GITHUB_TOKEN is not set in this window.');
  process.exit(1);
}

const headers = {
  Authorization: `Bearer ${TOKEN}`,
  Accept: 'application/vnd.github+json',
  'X-GitHub-Api-Version': '2022-11-28',
  'User-Agent': 'gzgc-ci-trigger'
};

async function gh(method, url, body) {
  const res = await fetch(API + url, {
    method,
    headers: body ? { ...headers, 'Content-Type': 'application/json' } : headers,
    body: body ? JSON.stringify(body) : undefined
  });
  const text = await res.text();
  if (!res.ok) throw new Error(`${method} ${url} -> ${res.status}: ${text}`);
  return text ? JSON.parse(text) : null;
}

(async () => {
  console.log(`Triggering ${WORKFLOW} on ${OWNER}/${REPO} (ref: ${REF})`);

  // 先确认 workflow 已经存在，否则 dispatch 会 404
  try {
    const wf = await gh('GET', `/repos/${OWNER}/${REPO}/actions/workflows/${WORKFLOW}`);
    console.log(`workflow found: ${wf.name} (state: ${wf.state})`);
  } catch (e) {
    console.error('workflow 不存在或不可读，先把 .github/workflows/release.yml 推上去。');
    throw e;
  }

  await gh('POST', `/repos/${OWNER}/${REPO}/actions/workflows/${WORKFLOW}/dispatches`, {
    ref: REF
  });
  console.log('dispatch accepted (HTTP 204)');

  // 等几秒让 run 创建出来，再报它的地址
  await new Promise((r) => setTimeout(r, 6000));
  const runs = await gh('GET', `/repos/${OWNER}/${REPO}/actions/runs?per_page=1`);
  const run = runs.workflow_runs && runs.workflow_runs[0];
  if (run) {
    console.log('');
    console.log(`run #${run.run_number}  status=${run.status}  conclusion=${run.conclusion || '-'}`);
    console.log(`https://api.github.com/repos/${OWNER}/${REPO}/actions/runs/${run.id}`);
  }
  console.log('DONE');
})().catch((err) => {
  console.error('FAILED:', err.message);
  process.exit(1);
});
