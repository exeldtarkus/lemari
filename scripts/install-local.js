// Build VSIX lalu install ke VS Code lokal, hanya jika versi di package.json berbeda dari yang terpasang.
// Dari WSL, extension di-install ke VS Code Windows (bukan server WSL), karena fitur WSL <-> Windows harus jalan di sisi UI Windows.
// Ikut dipasang ke setiap profile VS Code yang sudah memasang extension ini (tiap profile punya daftar extension sendiri).
// run: npm run install:local   (-- --force = pasang ulang walau versi sama)
const { execSync, execFileSync } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');

const root = path.join(__dirname, '..');
const pkg = require(path.join(root, 'package.json'));
const id = `${pkg.publisher}.${pkg.name}`;
const force = process.argv.includes('--force');
const vsix = `${pkg.name}-${pkg.version}.vsix`;

const isWsl = process.platform === 'linux' && /microsoft/i.test(os.release());
// tanpa shell supaya backslash path \\wsl.localhost\... utuh; cmd.exe menolak cwd UNC, jadi jalankan dari /mnt/c
const code = (args, opts = {}) => isWsl
  ? execFileSync('cmd.exe', ['/c', 'code', ...args], { cwd: '/mnt/c', ...opts })
  : execFileSync('code', args, { cwd: root, shell: process.platform === 'win32', ...opts });

const run = (cmd) => execSync(cmd, { cwd: root, stdio: 'inherit' });

function installedVersion() {
  const list = code(['--list-extensions', '--show-versions'], { encoding: 'utf8' });
  const line = list.split(/\r?\n/).find((l) => l.toLowerCase().startsWith(`${id.toLowerCase()}@`));
  return line?.split('@')[1];
}

function readJson(file) {
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch (e) {
    if (e.code !== 'ENOENT') {
      console.error(`[install-local] ERROR baca ${file}: ${e.message}\n${e.stack}`);
    }
    return undefined;
  }
}

// folder User VS Code (di WSL: milik VS Code Windows)
function userDir() {
  if (isWsl) {
    const appData = execFileSync('cmd.exe', ['/c', 'echo %APPDATA%'], { cwd: '/mnt/c', encoding: 'utf8' }).trim();
    return path.join(execFileSync('wslpath', ['-u', appData], { encoding: 'utf8' }).trim(), 'Code', 'User');
  }
  if (process.platform === 'win32') return path.join(process.env.APPDATA, 'Code', 'User');
  if (process.platform === 'darwin') return path.join(os.homedir(), 'Library', 'Application Support', 'Code', 'User');
  return path.join(os.homedir(), '.config', 'Code', 'User');
}

// profile non-Default yang sudah memasang extension ini: [{ name, version }]
function profilesWithExtension(dir) {
  const profiles = readJson(path.join(dir, 'globalStorage', 'storage.json'))?.userDataProfiles ?? [];
  return profiles
    .map((p) => ({
      name: p.name,
      version: (readJson(path.join(dir, 'profiles', p.location, 'extensions.json')) ?? [])
        .find((e) => e.identifier?.id?.toLowerCase() === id.toLowerCase())?.version,
    }))
    .filter((p) => p.version);
}

// target install: Default (name undefined) + profile yang versinya beda dari package.json
function installTargets(defaultVersion, profiles, version, forced) {
  return [{ name: undefined, version: defaultVersion }, ...profiles].filter((t) => forced || t.version !== version);
}

if (process.argv.includes('--self-test')) {
  const assert = require('assert');
  const names = (ts) => ts.map((t) => t.name ?? 'Default');
  assert.deepStrictEqual(names(installTargets('1.0.0', [{ name: 'A', version: '1.0.0' }, { name: 'B', version: '0.9.0' }], '1.0.0', false)), ['B']);
  assert.deepStrictEqual(names(installTargets(undefined, [], '1.0.0', false)), ['Default']);
  assert.deepStrictEqual(names(installTargets('1.0.0', [{ name: 'A', version: '1.0.0' }], '1.0.0', true)), ['Default', 'A']);
  console.log('[install-local] self-test ok');
  process.exit(0);
}

const targets = installTargets(installedVersion(), profilesWithExtension(userDir()), pkg.version, force);
if (!targets.length) {
  console.log(`[install-local] ${id}@${pkg.version} sudah terpasang di Default dan semua profile. Tidak melakukan apa-apa.`);
  console.log('[install-local] Naikkan version di package.json (npm version patch), atau jalankan dengan -- --force.');
  process.exit(0);
}

for (const t of targets) {
  console.log(`[install-local] ${id} [${t.name ?? 'Default'}]: ${t.version ?? 'belum terpasang'} -> ${pkg.version}${isWsl ? ' (VS Code Windows)' : ''}`);
}
run('npm run package');
let failed = 0;
const installTo = (file) => {
  for (const t of targets) {
    try {
      code(['--install-extension', file, '--force', ...(t.name ? ['--profile', t.name] : [])], { stdio: 'inherit' });
    } catch (e) {
      failed++;
      console.error(`[install-local] ERROR install ke profile ${t.name ?? 'Default'} gagal: ${e.message}\n${e.stack}`);
    }
  }
};
if (isWsl) {
  // VS Code menolak install dari UNC (\\wsl.localhost), jadi salin VSIX ke %TEMP% Windows dulu
  const winTemp = execFileSync('cmd.exe', ['/c', 'echo %TEMP%'], { cwd: '/mnt/c', encoding: 'utf8' }).trim();
  const tempVsix = path.join(execFileSync('wslpath', ['-u', winTemp], { encoding: 'utf8' }).trim(), vsix);
  fs.copyFileSync(path.join(root, vsix), tempVsix);
  try {
    installTo(`${winTemp}\\${vsix}`);
  } finally {
    fs.rmSync(tempVsix, { force: true });
  }
} else {
  installTo(path.join(root, vsix));
}
console.log('[install-local] Selesai. Jalankan "Developer: Reload Window" di VS Code.');
process.exit(failed ? 1 : 0);
