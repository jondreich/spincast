#!/usr/bin/env node
// Installs the built IPK on the TV and launches it.
//   pnpm run deploy     install + launch
//   pnpm launch         launch only
//   pnpm inspect        Web Inspector for the running app
// Target: TV_DEVICE env var, else the default device from `ares-setup-device`.
//
// Rooted TVs (device user "root") are driven with the system ssh: the ares CLI's
// SSH library fails to run commands against Homebrew Channel's SSH server, and
// luna-send only prints output when it has a terminal (hence ssh -tt).
// Developer Mode TVs (user "prisoner") use the ares CLI as normal.
'use strict';
const { execFileSync, spawn } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');

const root = path.join(__dirname, '..');
const bin = (cmd) => path.join(root, 'node_modules', '.bin', cmd);
const appinfo = JSON.parse(fs.readFileSync(path.join(root, 'app', 'appinfo.json'), 'utf8'));
const ipk = path.join(root, 'dist', `${appinfo.id}_${appinfo.version}_all.ipk`);
const mode = process.argv[2];

function run(cmd, args, opts = {}) {
  console.log('$', path.basename(cmd), args.join(' '));
  try {
    execFileSync(cmd, args, { stdio: 'inherit', ...opts });
  } catch (err) {
    if (err.status === 255) {
      console.error(`\nCould not reach the TV. Is it switched on and awake, and still at ${device.deviceinfo.ip}?`);
    }
    process.exit(err.status || 1);
  }
}

// Find the target device in the ares CLI's device list.
const devices = JSON.parse(execFileSync(bin('ares-setup-device'), ['--listfull'], { encoding: 'utf8' }));
const wanted = process.env.TV_DEVICE;
const device = devices.find((d) => (wanted ? d.name === wanted : d.default));
if (!device) {
  console.error(wanted ? `No device named "${wanted}". Run "pnpm device:list".` : 'No default device. Run "pnpm device:add".');
  process.exit(1);
}

if (!fs.existsSync(ipk) && mode !== '--launch-only' && mode !== '--inspect') {
  console.error(`Missing ${path.relative(root, ipk)}. Run "pnpm build" first.`);
  process.exit(1);
}

if (device.deviceinfo.user === 'root') rooted();
else devMode();

function rooted() {
  const { ip, port } = device.deviceinfo;
  const key = device.details && device.details.privatekey;
  const sshArgs = ['-p', port, '-o', 'BatchMode=yes', '-o', 'ConnectTimeout=10'];
  if (key) sshArgs.push('-i', path.isAbsolute(key) ? key : path.join(os.homedir(), '.ssh', key));
  const target = `root@${ip}`;
  const ssh = (args, opts) => run('ssh', [...sshArgs, ...args], opts);
  const upload = (local, remote) => ssh([target, `cat > ${remote}`], { stdio: [fs.openSync(local, 'r'), 'inherit', 'inherit'] });

  if (mode === '--inspect') {
    console.log('Tunnelling the TV inspector (port 9998) to http://localhost:9998. Ctrl-C to stop.');
    const tunnel = spawn('ssh', [...sshArgs, '-N', '-L', '9998:localhost:9998', target], { stdio: 'inherit' });
    setTimeout(() => spawn('open', ['http://localhost:9998'], { stdio: 'ignore' }), 1500);
    tunnel.on('exit', (code) => process.exit(code || 0));
    return;
  }

  if (mode !== '--launch-only') {
    const remoteIpk = `/tmp/${path.basename(ipk)}`;
    upload(ipk, remoteIpk);
    upload(path.join(__dirname, 'tv-install.sh'), '/tmp/spincast-tv-install.sh');
    console.log(`Installing ${appinfo.id} ${appinfo.version}`);
    ssh(['-tt', '-q', target, `sh /tmp/spincast-tv-install.sh ${appinfo.id} ${remoteIpk}`]);
  }
  ssh(['-tt', '-q', target,
    `luna-send -n 1 luna://com.webos.service.applicationmanager/launch '{"id":"${appinfo.id}"}'`]);
}

function devMode() {
  const d = ['-d', device.name];
  if (mode === '--inspect') return run(bin('ares-inspect'), [...d, '--app', appinfo.id, '--open']);
  if (mode !== '--launch-only') run(bin('ares-install'), [...d, ipk]);
  run(bin('ares-launch'), [...d, appinfo.id]);
}
