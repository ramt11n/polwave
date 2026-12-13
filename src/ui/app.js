'use strict';

const $ = selector => document.querySelector(selector);
const desktop = window.bridge;
const get = (key, fallback) => {
  try { return JSON.parse(localStorage.getItem('polwave.' + key)) ?? fallback; }
  catch { return fallback; }
};
const save = (key, value) => {
  try { localStorage.setItem('polwave.' + key, JSON.stringify(value)); }
  catch { /* The current session still works if browser storage is disabled. */ }
};
const devices = ['xbox', 'ps', 'tv', 'other'];
const navigation = { connection: 'route', gaming: 'game', diagnostics: 'pulse', settings: 'gear', support: 'heart' };
const safe = value => String(value ?? '').replace(/[&<>"']/g, character =>
  ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[character]);
const bdi = value => '<bdi dir="ltr" class="number">' + safe(value) + '</bdi>';
let lang = get('lang', 'en') === 'fa' ? 'fa' : 'en';
let page = 'connection';
const legacy = get('device', null);
const storedDevices = get('devices', legacy ? [{ ...legacy, id: 'migrated-device', enabled: true }] : []);
let profiles = Array.isArray(storedDevices) ? storedDevices.filter(item => item && devices.includes(item.type)
  && /^[a-z0-9-]{1,50}$/i.test(item.id) && ['ip', 'dns1', 'dns2'].every(key => typeof item[key] === 'string')).slice(0, 16) : [];
let profile = profiles.find(item => item.id === get('selected-device', null)) ?? profiles[0] ?? null;
let dnsPresets = [];
let routeDrafts = {};
let connectivity = null;
let gameProfiles = [];
let selectedGame = get('game', 'fc');
let gameResult = null;
let compareGameDNS = false;
let localCheck = null;
let endpointLookup = false;
let cfg = null;
let stage = 1;
let dialogError = '';
let match = null;
let egress = null;
let speed = null;
let network = null;
let session = { phase: 'idle', available: false };
let loading = true;
let scanning = false;
let lastScan = 0;
let busyAction = '';
let networkError = '';
let toastTimer;
let dialogTrigger;
let updateState = { phase: 'idle', enabled: true, includePreviews: false };
let receiveRoutes = [];
let selectedRoute = '';
const supported = desktop?.platform === 'darwin';
const wizard = $('#setup');
const t = name => strings[name]?.[lang === 'fa' ? 1 : 0] ?? strings.systemError[lang === 'fa' ? 1 : 0];
const txt = name => safe(t(name));
const ico = name => '<i class="icon icon-' + name + '" aria-hidden="true"></i>';
const pill = (text, tone) => '<span class="pill ' + tone + '"><span class="led"></span>' + safe(text) + '</span>';
const arrow = () => '<span class="arrow" aria-hidden="true">→</span>';
const action = (name, label, style = '', icon = '', disabled = false) => {
  const form = { next: 'device-form', compare: 'verify-form' }[name];
  return '<button ' + (form ? 'type="submit" form="' + form + '"' : 'type="button" data-action="' + name + '"') +
    ' class="button ' + style + '"' + (disabled ? ' disabled' : '') + '>' +
    (icon ? ico(icon) : '') + '<span>' + txt(busyAction === name ? 'work' : label) + '</span></button>';
};
const row = (label, value, forceLTR = true) => '<div class="detail-row"><dt>' + txt(label) +
  '</dt><dd>' + (value ? (forceLTR ? bdi(value) : safe(value)) : '<span class="muted">—</span>') + '</dd></div>';
const panelTitle = (icon, label, right = '') => '<div class="panel-heading"><span class="icon-box">' + ico(icon) +
  '</span><h2>' + txt(label) + '</h2>' + right + '</div>';

function announce(text) {
  const toast = wizard.open ? $('#dialog-toast') : $('#toast');
  toast.textContent = text;
  toast.classList.add('visible');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    toast.classList.remove('visible');
    if (toast.id === 'dialog-toast') toast.textContent = '';
  }, 5500);
}

function activeMatch() {
  const device = bridgeDevice();
  return session.phase === 'running' && device?.enabled && match?.same && match.device === device.id && match.revision === session.revision;
}

function statusView() {
  if (activeMatch()) return ['matched', 'matchedCopy', 'good'];
  if (session.phase === 'running') return ['configured', 'activeCopy', 'good'];
  if (session.phase === 'recovery') return ['restoreNeeded', 'recoverCopy', 'warn'];
  if (session.phase === 'paused') return ['paused', 'pausedCopy', 'warn'];
  if (!supported) return ['inactive', desktop?.platform === 'win32' ? 'windowsCopy' : 'unsupported', 'neutral'];
  if (network?.tunnel && network?.lan) return ['prepare', 'readyCopy', 'ready'];
  return ['inactive', 'intro', 'neutral'];
}

function sidebar() {
  return `<div class="brand"><img src="assets/mark.png" alt="" width="40" height="40"><div>Polwave</div></div>
    <div class="side-label">${txt('nav')}</div>
    <nav aria-label="${txt('nav')}">${Object.keys(navigation).map(name =>
      `<button data-action="nav-${name}" class="nav-item ${page === name ? 'selected' : ''}"
        ${page === name ? 'aria-current="page"' : ''}>${ico(navigation[name])}
        <span>${txt(name)}</span>${page === name ? '<span class="nav-light"></span>' : ''}</button>`).join('')}</nav>
    <div class="sidebar-bottom"><span class="local-icon">${ico('lock')}</span><div><strong>${txt('offlineReady')}</strong>
      <span>${txt('offlineCopy')}</span></div></div>`;
}

function topbar() {
  const tone = network?.lan ? 'good' : 'neutral';
  return `<div class="top-location">${ico(navigation[page])}
      <span>${txt(page)}</span></div>
    <div class="top-controls">${pill(t(loading ? 'checking' : network?.lan ? 'lanReady' : 'noLan'), tone)}
      <button class="locale" data-action="toggle-lang" aria-label="${txt('appLanguage')}">${ico('globe')}
        <span lang="${lang === 'en' ? 'fa' : 'en'}">${lang === 'en' ? 'فارسی' : 'English'}</span></button>
    </div>`;
}

function node(icon, title, detail, note, state) {
  return `<div class="route-node ${state}"><div class="node-icon">${ico(icon)}</div>
    <strong>${txt(title)}</strong><span class="node-detail">${bdi(detail)}</span>
    <span class="node-note">${safe(note)}</span></div>`;
}

function deviceLabel(device) {
  return typeof device?.name === 'string' && device.name.trim() ? device.name.trim() : t(device?.type || 'noDevice');
}

function vpnDevices(devices) {
  return devices.filter(device => device.mode !== 'dns');
}

function bridgeDevice() {
  if (profile && profile.mode !== 'dns') return profile;
  const devices = vpnDevices(profiles);
  return devices.find(device => device.id === match?.device) ?? devices[0];
}

function vpnClients(devices) {
  return vpnDevices(devices).map(({ ip, dns1, dns2, enabled, dnsForward }) => ({ ip, dns1, dns2, enabled, dnsForward }));
}

function deviceAction(name, label, device, toggle = false) {
  const state = toggle ? ` aria-pressed="${device.enabled === true}"` : '';
  return `<button type="button" class="button quiet" data-action="${name}" data-device="${safe(device.id)}"${state}
    ${busyAction ? 'disabled' : ''}><span>${txt(label)}</span></button>`;
}

function devicesPanel() {
  const running = session.phase === 'running';
  return `<section class="surface info-card devices-panel">${panelTitle('game', 'savedDevices')}
    ${profiles.length ? `<ul class="device-list">${profiles.map(device => `<li>
      <div><strong>${safe(deviceLabel(device))}</strong><span>${txt(device.mode === 'dns' ? 'routeDnsOnly' : 'routeVpn')}
      ${device.mode === 'dns' ? '' : ' · ' + bdi(device.ip)}</span>
      ${device.dnsForward ? `<span>${txt('dnsForwarded')}</span>` : ''}</div>
      <div class="update-control">${device.mode === 'dns' ? '' :
        deviceAction('device-toggle', device.enabled ? (running ? 'shareEnabled' : 'shareReady') : 'sharePaused', device, true)}
      ${deviceAction('device-guide', 'deviceGuide', device)}${deviceAction('device-edit', 'editDevice', device)}
      ${supported && device.mode !== 'dns' ? deviceAction('device-forward', 'dnsForwardAction', device) : ''}
      ${deviceAction('device-remove', 'removeDevice', device)}</div></li>`).join('')}</ul>`
    : `<p>${txt(supported ? 'emptyDevices' : 'emptyDnsDevices')}</p>`}
    <div class="update-control">
      ${supported ? action('open-setup', profiles.length ? 'addAnother' : 'add', 'quiet', 'plus', profiles.length >= 16 || !!busyAction) : ''}
      ${action('add-dns', 'addDeviceDns', 'quiet', 'globe', profiles.length >= 16 || !!busyAction)}
    </div>
    ${supported && profiles.some(device => device.mode === 'dns') ? `<p>${txt('dnsSplitHelp')}</p>` : ''}
    ${running && profiles.some(device => device.enabled && device.dnsForward) && session.relayAvailable
      ? `<p>${txt('dnsForwardReplies')} · ${bdi(session.forwardedDns ?? 0)}</p>` : ''}
    ${running ? `<p>${txt('devicePauseTip')}</p>` : ''}</section>`;
}

function sharingPanel() {
  if (!supported) return '';
  const positive = session.phase !== 'running' && network?.forwarding;
  const setting = { enabled: 'updateOn', disabled: 'updateOff' }[network?.appleSharing] || 'unavailable';
  return `<section class="surface info-card">${panelTitle('gear', 'systemSharingTitle')}
    <dl>${row('kernelForwarding', t(network?.forwarding ? 'updateOn' : 'updateOff'), false)}
      ${row('appleSharing', t(setting), false)}${row('helperState', t(session.available ? 'helperOn' : 'helperMissing'), false)}</dl>
    <p>${txt('systemSharingHelp')}</p><div class="update-control">
      ${action('open-mac-sharing', 'openMacSharing', 'quiet', 'gear', !!busyAction)}
      ${positive ? action(session.available ? 'prepare-mac' : 'install', session.available ? 'prepareMac' : 'install',
      'quiet', 'stop', !!busyAction) : ''}
      ${session.phase === 'recovery' ? action('recover', 'restore', 'quiet', 'refresh', !!busyAction) : ''}
    </div></section>`;
}

function connectionPage() {
  const lan = network?.lan;
  const tunnel = network?.tunnel;
  const [status, description, tone] = statusView();
  const forwardingInUse = network?.forwarding && session.phase === 'idle';
  const running = session.phase === 'running';
  const vpnDevice = bridgeDevice();
  const mainAction = running && session.owned ? action('stop', 'stop', 'danger power', 'stop', !!busyAction)
    : session.phase === 'recovery' ? action('recover', 'restore', 'primary power', 'refresh', !!busyAction)
    : supported ? (profiles.length && !vpnDevice ? action('show-dns-guide', 'deviceGuide', 'primary power', 'globe', !!busyAction)
      : action('start', 'startAll', 'primary power', 'route', running || !!busyAction))
    : action('nav-diagnostics', 'openDiagnostics', 'primary', 'pulse');
  const deviceIcon = ['tv', 'other'].includes(vpnDevice?.type) ? 'screen' : 'game';
  return `<div class="page-intro"><div><h1>${txt('title')}</h1><p>${txt(supported ? 'subtitle' : 'windowsSubtitle')}</p></div>
      ${action('refresh', 'refresh', 'quiet', 'refresh', scanning)}</div>
    ${networkError ? `<p class="notice warning" role="status">${txt(networkError)}</p>` : ''}
    <section class="surface bridge-panel" aria-labelledby="path-title">
      <header class="bridge-head"><div class="bridge-heading"><span class="icon-box">${ico('route')}</span><h2 id="path-title">${txt('path')}</h2></div>
        <span class="tag">${ico('wifi')}${txt('sameWifi')}</span></header>
      <div class="route-field ${running ? 'route-active' : ''}">
        <div class="path-decoration" aria-hidden="true"><div class="route-line"></div><div class="route-line"></div></div>
        ${node('shield', 'source', network?.provider?.name || tunnel?.name || '—', tunnel?.name || t(network?.split ? 'split' : 'noTunnel'), tunnel ? 'detected' : '')}
        ${node('screen', 'computer', lan?.ip || '—', lan?.name || t('noAddress'), lan ? 'detected' : '')}
        ${node(deviceIcon, 'receiving', vpnDevice?.ip || '—', deviceLabel(vpnDevice), activeMatch() ? 'detected' : 'pending')}
      </div>
      <div class="bridge-foot"><div class="route-status">${pill(t(status), tone)}<p>${txt(description)}</p>
      ${running ? `<p>${txt('runningDevices')} · ${vpnDevices(profiles).filter(device => device.enabled).length}</p>` : ''}</div>${mainAction}</div>
    </section>
    ${devicesPanel()}
    ${forwardingInUse ? `<div class="notice warning"><div class="icon-box">${ico('info')}</div>
      <span>${txt('forwardingInUse')}</span>${action('nav-diagnostics', 'systemSharingTitle', 'quiet')}</div>` : ''}
    <div class="notice"><div class="icon-box">${ico('info')}</div>
       <div><strong>${txt('ipv4OnlyTitle')}</strong><span>${txt('ipv4Only')}</span></div></div>`;
}

function diagnosticsPage() {
  const lan = network?.lan;
  const tunnel = network?.tunnel;
  const samples = speed?.samples.filter(value => value !== null) ?? [];
  const median = samples.length ? [...samples].sort((a, b) => a - b)[Math.floor(samples.length / 2)] : null;
  const metric = (label, value, unit) => `<div class="metric"><span>${txt(label)}</span>
    <strong>${value === null || value === undefined ? '—' : new Intl.NumberFormat(lang, { maximumFractionDigits: 2 }).format(value)}
      </strong><small>${txt(unit)}</small></div>`;
  return `<div class="page-intro"><div><h1>${txt('diagnostics')}</h1><p>${txt('diagSub')}</p></div>
      ${action('refresh', 'refresh', 'quiet', 'refresh', scanning)}</div>
    ${networkError ? `<p class="notice warning" role="status">${txt(networkError)}</p>` : ''}
    <div class="two-col">
      <section class="surface info-card">${panelTitle('wifi', 'routeSnapshot')}
        <dl>${row('local', lan?.ip)}${row('mask', lan?.mask)}${row('router', lan?.router)}
          ${row('upstream', network?.route)}${row('source', tunnel?.ip)}
          ${row('provider', network?.provider?.name)}${row('dnsFromVpn', network?.dns?.join(', '))}</dl>
        ${network?.provider ? `<p>${txt(network.provider.confirmed ? 'providerConfirmed' : 'providerUnconfirmed')}</p>` : ''}
        <details><summary>${txt('detected')}</summary><p>${network?.tunnels?.length ?
          network.tunnels.map(item => bdi(item.name) + ' · ' + bdi(item.ip)).join('<br>') : txt('noTunnel')}</p></details>
        ${action('copy-summary', 'summary', 'quiet', 'copy')}
      </section>
      <section class="surface info-card">${panelTitle('globe', 'exit')}
        <p>${txt('exitCopy')}</p>
        <dl>${row('hostIp', egress?.ip)}${row('exitAt', [egress?.city, egress?.region, egress?.country].filter(Boolean).join(', '))}
          ${row('currentRoute', egress?.route)}${row('endpointRegion', egress?.endpoint ?
            [egress.endpoint.city, egress.endpoint.region, egress.endpoint.country].filter(Boolean).join(', ') : '')}</dl>
        <label class="inline-option"><input id="endpoint-lookup" type="checkbox" ${endpointLookup ? 'checked' : ''}
          ${network?.provider?.serverIP ? '' : 'disabled'}><span>${txt('lookupServer')}</span></label>
        <p>${txt(network?.provider?.serverIP ? 'endpointPrivacy' : 'endpointUnavailable')}</p>
        ${action('egress', 'ipTest', 'quiet', 'globe', !!busyAction)}
        ${supported && bridgeDevice()?.enabled && session.phase === 'running'
          ? action('open-verify', 'compare', 'quiet', 'check') : ''}
      </section>
    </div>
    ${sharingPanel()}
    <section class="surface info-card">${panelTitle('check', 'hostConnection')}
      ${connectivity ? `<dl>${row('dnsCheck', t(connectivity.dns ? 'statePassed' : 'stateFailed'), false)}
        ${row('httpsCheck', connectivity.https.filter(status => status === 'passed').length + '/2')}</dl>
        ${connectivity.https.includes('certificate') ? `<p class="notice warning">${txt('certificateDetected')}</p>` : ''}` : ''}
      ${action('connectivity', 'runConnectivity', 'quiet', 'check', !!busyAction)}
      <p>${txt('tvTLS')}</p></section>
    <section class="surface info-card speed-card">${panelTitle('pulse', 'speedTitle')}
      <p>${txt('speedCopy')}</p><div class="metrics">${metric('down', speed?.down, 'unitsMbps')}
        ${metric('up', speed?.up, 'unitsMbps')}${metric('latency', median, 'unitsMs')}</div>
      <div class="speed-actions">${action('speed', 'speedRun', 'primary', 'pulse', !!busyAction)}
        ${speed ? `<span>${txt('failedSamples')} · ${3 - samples.length}/3</span>` : ''}</div>
    </section>
    <div class="notice"><div class="icon-box">${ico('info')}</div><div><strong>${txt('regionHelp')}</strong>
      <span>${txt('regionCopy')}</span></div></div>`;
}

function gamingPage() {
  const game = gameProfiles.find(item => item.id === selectedGame);
  const ready = supported && network?.tunnel && network.route === network.tunnel.name;
  return `<div class="page-intro"><div><h1>${txt('gaming')}</h1><p>${txt('gamingIntro')}</p></div></div>
    ${game ? `<div class="game-picker" role="group" aria-label="${txt('gamePicker')}">
      ${gameProfiles.map(item => `<button class="button quiet" type="button" data-action="pick-game-${safe(item.id)}"
        aria-pressed="${item.id === selectedGame}"><bdi>${safe(item.name)}</bdi></button>`).join('')}
    </div>
    <div class="two-col">
      <section class="surface info-card game-help">${panelTitle('check', 'gameSignIn')}
        <p>${txt('gameSignIn-' + game.id)}</p>
        <div class="update-control">${action('game-link-status', 'gameStatus', 'quiet', 'globe')}
          ${game.links.includes('account') ? action('game-link-account', 'gameAccount', 'quiet') : ''}</div>
      </section>
      <section class="surface info-card game-help">${panelTitle('pulse', 'gameLag')}
        <p>${txt('gameLag-' + game.id)}</p>
        ${action('game-link-guide', 'gameGuide', 'quiet', 'info')}
      </section>
    </div>
    <section class="surface info-card">${panelTitle('route', 'gameConsole')}
      <p>${txt('gameConsoleHelp')}</p>
      ${action('game-link-xbox', 'gameXboxStatus', 'quiet', 'globe')}
    </section>
    <section class="surface info-card">${panelTitle('globe', 'gameDns')}
      <p>${txt('gameDnsHelp')}</p>
      <p>${game.hosts.map(bdi).join(' · ')}</p>
      ${supported ? `<label class="inline-option"><input id="game-compare-dns" type="checkbox"
        ${compareGameDNS ? 'checked' : ''} ${busyAction === 'game-check' ? 'disabled' : ''}>
        <span>${txt('gameCompareDns')}</span></label>
      <p>${txt('gameCompareHelp')}</p>
      ${ready ? action('game-check', 'gameRun', 'primary', 'pulse', !!busyAction)
        : `<p class="notice warning">${txt(loading ? 'work' : 'gameNeedsVPN')}</p>`}
      <div role="status" aria-busy="${busyAction === 'game-check'}">${gameResult?.error
        ? `<p class="notice warning">${txt(gameResult.error)}</p>` : gameResult ? gamingResults(game) : ''}</div>`
        : `<p class="notice">${txt('gameWindows')}</p>`}
    </section>` : `<p role="status">${txt(gameProfiles.length ? 'systemError' : 'gameLoading')}</p>`}`;
}

function gamingResults(game) {
  const groups = gameResult.groups;
  const baseline = groups[0].rows.filter(row => row.answers);
  const answered = row => row.answers?.every(answer => answer.state === 'answered');
  const complete = baseline.some(answered);
  const alternatives = groups.slice(1).filter(group => group.rows.length === 2 && group.rows.every(answered));
  const tryAlternative = baseline.length > 0 && !complete && alternatives.length > 0;
  const guidance = complete ? 'gameDnsHealthy' : tryAlternative ? 'gameDnsAlternative'
    : baseline.length ? 'gameDnsInconclusive' : 'gameDnsNoBaseline';
  return `<p class="notice"><span>${txt(guidance)}</span></p>
    ${groups.map(group => `<div class="game-result"><h3>${txt('gameProvider-' + group.provider)}</h3>
      ${group.rows.length ? `<ul>${group.rows.map(row => `<li><strong>${bdi(row.server)}</strong>
        ${row.state === 'outside' ? `<p>${txt('gameAnswer-outside')}</p>` : `<dl>${row.answers.map((answer, index) =>
          `<div class="detail-row"><dt>${bdi(game.hosts[index])}</dt><dd>${txt('gameAnswer-' + answer.state)}
          ${answer.ms === undefined ? '' : ` · ${bdi(answer.ms)} ${txt('unitsMs')}`}</dd></div>`).join('')}</dl>`}
      </li>`).join('')}</ul>` : `<p>${txt('gameNoServers')}</p>`}
      ${tryAlternative && alternatives.includes(group) ? action('copy-game-' + group.provider, 'gameCopyDns', 'quiet', 'copy') : ''}
    </div>`).join('')}`;
}

function updatesPanel() {
  const phase = updateState.phase === 'current' && updateState.includePreviews ? 'updateCurrentPreviews'
    : 'update' + updateState.phase[0].toUpperCase() + updateState.phase.slice(1);
  const waiting = ['checking', 'downloading', 'installing', 'waiting'].includes(updateState.phase);
  return `<section class="surface info-card update-panel">${panelTitle('refresh', 'updates')}
    <p>${txt('updateAutoHelp')}</p><dl>${row('updateVersion', updateState.version)}</dl>
    <div class="update-control">
      <button type="button" class="button quiet" data-action="toggle-updates" aria-label="${txt('updateAuto')}"
        aria-pressed="${updateState.enabled}">${txt(updateState.enabled ? 'updateOn' : 'updateOff')}</button>
      <button type="button" class="button quiet" data-action="toggle-previews" aria-pressed="${updateState.includePreviews}"
        aria-describedby="preview-update-help" ${waiting ? 'disabled' : ''}>${txt('updateIncludePreviews')}</button>
      ${action('update-check', 'updateNow', 'quiet', 'refresh', waiting)}
      ${action('open-releases', updateState.phase === 'manual' ? 'updateOpenRelease' : 'updateDownloadPage', 'quiet')}
    </div>
    <p id="preview-update-help">${txt('updatePreviewHelp')}</p>
    <p role="status">${txt(phase)} ${updateState.available ? bdi('v' + updateState.available) : ''}
      ${updateState.preview ? ` · ${txt('updatePreviewLabel')}` : ''}</p>
    ${updateState.phase === 'downloading' ? `<progress value="${Number(updateState.percent) || 0}" max="100"
      aria-label="${txt('updateDownloading')}"></progress>` : ''}
  </section>`;
}

function supportPage() {
  const selected = receiveRoutes.find(route => route.id === selectedRoute);
  return `<div class="page-intro"><div><h1>${txt('supportTitle')}</h1><p>${txt('supportCopy')}</p></div></div>
    <section class="surface info-card">
      ${panelTitle('heart', 'contributeTitle')}<p>${txt('contributeCopy')}</p>
      <div class="update-control">${action('community-source', 'starSource', 'primary', 'heart')}
        ${action('community-report', 'reportIssue', 'quiet')}
        ${action('community-feedback', 'emailMaker', 'quiet')}
        ${action('community-maker', 'makerLink', 'quiet')}</div>
    </section>
    <section class="surface info-card">
      ${panelTitle('lock', 'donateTitle')}<p>${txt('donateCopy')}</p>
      <label class="field"><span>${txt('donateChoose')}</span><select id="donation-route">
        <option value="">${txt('donatePlaceholder')}</option>
        ${receiveRoutes.map(route => `<option value="${safe(route.id)}" ${selected?.id === route.id ? 'selected' : ''}>
          ${safe(route.asset)} · ${safe(route.network)} · ${safe(route.standard)}</option>`).join('')}
      </select></label>
      ${selected ? `<div class="donation-card">
        <img src="assets/wallet-${safe(selected.id)}.png" width="180" height="180" alt="${txt('donateQR')} · ${safe(selected.asset)} · ${safe(selected.network)}">
        <div><h3>${bdi(selected.asset + ' · ' + selected.network)}</h3><p>${txt('donateScan')}</p>
        <label class="field"><span>${txt('donateAddress')}</span><input readonly dir="ltr" value="${safe(selected.address)}"></label>
        <div class="update-control">${action('copy-donation', 'donateCopyAddress', 'quiet', 'copy')}
          ${action('open-wallet', 'donateWallet', 'primary')}</div>
        <p>${txt('donateMatch')}</p></div>
      </div>` : ''}
      <button class="text-button" data-action="community-plivvi">${txt('plivviLink')}${arrow()}</button>
    </section>`;
}

function settingsPage() {
  return `<div class="page-intro"><div><h1>${txt('settings')}</h1></div></div>
    <div class="two-col">
      <section class="surface info-card">${panelTitle('globe', 'locale')}
        <div class="segmented" role="group" aria-label="${txt('locale')}">
          <button data-action="set-en" aria-pressed="${lang === 'en'}" lang="en">English</button>
          <button data-action="set-fa" aria-pressed="${lang === 'fa'}" lang="fa">فارسی</button>
        </div></section>
      <section class="surface info-card">${panelTitle('lock', 'privacy')}<p>${txt('privacyCopy')}</p>
        </section>
    </div>
    ${desktop?.platform === 'win32' ? `<section class="surface info-card">${panelTitle('wifi', 'hotspot')}
      <p>${txt('hotspotCopy')}</p>${action('hotspot', 'openHotspot', 'quiet', 'wifi', !!busyAction)}</section>` : ''}
    ${supported ? `<section class="surface info-card">${panelTitle('gear', 'helperTitle')}
      <p>${txt(session.available ? 'helperOn' : 'helperCopy')}</p>
      ${session.available ? action('recover', 'restore', 'quiet', 'refresh', session.phase === 'running' || !!busyAction)
        : action('install', 'install', 'primary', 'plus', !!busyAction)}
      ${session.available && !session.relayAvailable
        ? action('install', 'upgradeDnsHelper', 'quiet', 'plus', session.phase === 'running' || !!busyAction) : ''}
    </section>` : ''}
    ${sharingPanel()}
    ${updatesPanel()}
    <section class="surface info-card">${panelTitle('refresh', 'undo')}<p>${txt('undoCopy')}</p></section>`;
}

function render() {
  const focused = document.activeElement?.dataset.action;
  document.documentElement.lang = lang;
  document.documentElement.dir = lang === 'fa' ? 'rtl' : 'ltr';
  $('#skip').textContent = t('skip');
  $('#sidebar').innerHTML = sidebar();
  $('#topbar').innerHTML = topbar();
  $('#main').innerHTML = { connection: connectionPage, gaming: gamingPage, diagnostics: diagnosticsPage, settings: settingsPage, support: supportPage }[page]();
  if (focused && !wizard.open) {
    document.querySelector(`[data-action="${CSS.escape(focused)}"]:not(:disabled)`)?.focus({ preventScroll: true });
  }
}

function formField(name, label, value, placeholder = '') {
  return `<label class="field"><span>${txt(label)}</span><input name="${name}" dir="ltr" inputmode="decimal"
    autocomplete="off" spellcheck="false" maxlength="24" value="${safe(value)}" placeholder="${safe(placeholder)}"></label>`;
}

function detailsForDevice() {
  return [
    ...(cfg.mode === 'dns' ? [] : [['deviceIp', cfg.ip], ['mask', network?.lan?.mask], ['gateway', network?.lan?.ip]]),
    ['dnsPrimary', cfg.dns1], ['dnsSecondary', cfg.dns2]
  ].filter(([, value]) => value);
}

function deviceValues() {
  return `<dl class="device-values">${detailsForDevice().map(([label, value]) => `<div><dt>${txt(label)}</dt><dd>
    ${bdi(value)}<button type="button" class="icon-button" data-action="copy-value" data-value="${safe(value)}"
    aria-label="${txt('copy')} ${txt(label)}">${ico('copy')}</button></dd></div>`).join('')}</dl>`;
}

function dnsPresetNote() {
  const found = dnsPresets.find(item => item.id === cfg.preset);
  return found?.note ? t(found.note) : '';
}

function directDnsFields() {
  return `${presetPicker('device-dns-preset', 'preset', cfg.preset, 'device-dns-note')}
  <p class="field-note dns-provider-note" id="device-dns-note" aria-live="polite">${safe(dnsPresetNote())}</p>
  <div class="form-pair">${formField('dns1', 'dnsPrimary', cfg.dns1)}${formField('dns2', 'dnsSecondary', cfg.dns2)}</div>`;
}

function presetPicker(id, name, preset, note) {
  return `<label class="field"><span>${txt('dnsProvider')}</span><select id="${id}" name="${name}"
    ${note ? `aria-describedby="${note}"` : ''}>
    <option value="">${txt('dnsCustom')}</option>
    ${['iran', 'public'].map(group => `<optgroup label="${txt('dnsGroup-' + group)}">${dnsPresets.filter(item => item.group === group)
      .map(item => `<option value="${safe(item.id)}" ${item.id === preset ? 'selected' : ''}>
        ${safe(item.name[lang === 'fa' ? 1 : 0])}</option>`).join('')}</optgroup>`).join('')}
  </select></label>`;
}

function forwardDnsFields() {
  return `<label class="inline-option"><input id="forward-dns" type="checkbox" ${cfg.forwardEnabled ? 'checked' : ''}>
    <span>${txt('dnsForwardAction')}</span></label>
  ${cfg.forwardEnabled ? `<p class="field-note">${txt('dnsForwardHelp')}</p>
    ${presetPicker('forward-dns-preset', 'forwardPreset', cfg.forwardPreset, '')}
    <div class="form-pair">${formField('forward1', 'dnsForwardPrimary', cfg.forward1)}${formField('forward2', 'dnsForwardSecondary', cfg.forward2)}</div>
    ${!session.relayAvailable && session.available ? action('install', 'upgradeDnsHelper', 'quiet', 'plus', session.phase === 'running' || !!busyAction) : ''}` : ''}`;
}

function renderWizard(focusTitle = false) {
  if (!cfg) return;
  const isLive = session.phase === 'running';
  const direct = cfg.mode === 'dns';
  const setupTitle = [profiles.some(item => item.id === cfg.id) ? 'editDeviceTitle' : direct ? 'addDeviceDns' : 'setupTitle',
    direct ? 'dnsApply' : 'writeTitle', 'verifyTitle'][stage - 1];
  const checkInfo = localCheck?.device === cfg.ip ? `<div class="notice ${localCheck.passed ? 'success' : ''}"><div>
    <p>${txt(localCheck.passed ? 'localTestPassed' : 'localTestHint')}</p>
    <p>${bdi(localCheck.url)}</p>${action('copy-local', 'copyLink', 'quiet', 'copy')}</div></div>` : '';
  const localButton = action('local-check', 'localTest', 'quiet', 'wifi', !!busyAction);
  let body;
  let footer = '';
  if (stage === 1) {
    body = `<form id="device-form" novalidate>
      <fieldset><legend>${txt('deviceType')}</legend><div class="options">
        ${devices.map(type => `<label class="device-option"><input type="radio" name="type" value="${type}"
          ${cfg.type === type ? 'checked' : ''}><span>${ico(type === 'tv' || type === 'other' ? 'screen' : 'game')}
          ${txt(type)}</span></label>`).join('')}
      </div></fieldset>
      <label class="field"><span>${txt('deviceName')}</span><input name="name" maxlength="40" autocomplete="off" value="${safe(cfg.name)}"></label>
      ${supported ? `<label class="field"><span>${txt('deviceRoute')}</span><select id="device-route-mode" name="mode">
        <option value="vpn" ${direct ? '' : 'selected'}>${txt('routeVpn')}</option>
        <option value="dns" ${direct ? 'selected' : ''}>${txt('routeDnsOnly')}</option>
      </select></label>` : ''}
      ${direct ? `<p class="field-note">${txt('dnsDirectHelp')}</p>${directDnsFields()}`
        : `<p>${txt('deviceFind')}</p>${formField('ip', 'deviceIp', cfg.ip, '192.168.1.25')}
      <p class="field-note">${txt('useExisting')}</p>
      <details ${dialogError === 'invalidDns' || dialogError === 'duplicateDns' ? 'open' : ''}><summary>DNS</summary>
        <div class="form-pair">${formField('dns1', 'dnsPrimary', cfg.dns1)}${formField('dns2', 'dnsSecondary', cfg.dns2)}</div>
        <p class="field-note">${txt('dnsHint')}</p>
      </details>${forwardDnsFields()}`}
    </form>`;
    footer = action('close', 'cancel', 'quiet') + action('next', 'next', 'primary', '', !!busyAction);
  } else if (stage === 2 && direct) {
    body = `<p>${txt('dnsRestoreRouter')}</p><p>${txt(cfg.type + 'DnsGuide')}</p>
      ${deviceValues()}
      ${dnsPresetNote() ? `<p class="notice">${safe(dnsPresetNote())}</p>` : ''}
      <p>${txt('dnsConsoleTest')}</p><p class="field-note">${txt('dnsUndo')}</p>`;
    footer = action('copy-config', 'copySettings', 'quiet', 'copy') + action('close', 'done', 'primary', 'check');
  } else if (stage === 2) {
    const needsUpgrade = cfg.dnsForward && !session.relayAvailable;
    const canStart = Boolean(network?.tunnel && network?.lan && session.available && session.phase !== 'recovery' && !network.forwarding && !needsUpgrade);
    body = `<p>${txt(cfg.type + 'Guide')}</p>
      ${deviceValues()}
      ${cfg.dnsForward ? `<p class="notice">${txt('dnsForwardGuide')} ${bdi([cfg.dnsForward.dns1, cfg.dnsForward.dns2].filter(Boolean).join(' / '))}.</p>` : ''}
      ${needsUpgrade && session.available ? action('install', 'upgradeDnsHelper', 'quiet', 'plus', isLive || !!busyAction) : ''}
      <p>${txt(isLive ? 'activeHint' : 'startHint')}</p>
      ${cfg.type === 'tv' ? `<p class="notice">${txt('tvTLS')}</p>` : ''}
      ${localButton}${checkInfo}
      ${!session.available ? `<p class="notice warning">${txt('helperCopy')}</p>${action('install', 'install', 'quiet', 'plus', !!busyAction)}
        ${action('refresh', 'refresh', 'quiet', 'refresh', scanning)}` : ''}
      ${!network?.tunnel ? `<p class="notice warning">${txt('waitingTunnel')}</p>` : ''}
      ${!isLive && network?.forwarding ? `<p class="notice warning">${txt('forwardingInUse')}</p>` : ''}
      ${session.phase === 'recovery' ? `<p class="notice warning">${txt('recoveryRequired')}</p>` : ''}`;
    footer = action(isLive ? 'copy-config' : 'back', isLive ? 'copySettings' : 'back', 'quiet',
      isLive ? 'copy' : '', !!busyAction) +
      (isLive ? action('verify-step', 'verificationStep', 'primary', 'check', !cfg.enabled) : action('start', 'start', 'primary', 'route', !canStart || !!busyAction));
  } else {
    body = `<p>${txt('verifyHint')}</p><dl>${row('hostIp', egress?.ip)}</dl>
      ${cfg.type === 'tv' ? `<p class="notice">${txt('tvTLS')}</p>` : ''}
      ${localButton}${checkInfo}
      <p class="field-note">${txt('exitCopy')}</p>
      ${action('egress', 'ipTest', 'quiet', 'globe', !!busyAction)}
      <form id="verify-form" novalidate>${formField('consoleIp', 'devicePublicIPv4', cfg.consoleIp || '')}
      </form>
      ${match ? `<p role="status" class="notice ${match.same ? 'success' : 'warning'}">${txt(match.same ?
        'verificationMatch' : 'verificationMismatch')}</p>` : ''}`;
    footer = action('back', 'back', 'quiet') + action(match?.same ? 'close' : 'compare', match?.same ? 'done' : 'manualCheck', 'primary', 'check', !!busyAction);
  }
  wizard.innerHTML = `<div class="dialog-head"><div><ol class="steps" aria-label="${txt('setupTitle')}">
    ${(direct ? ['deviceStep', 'settingsStep'] : ['deviceStep', 'settingsStep', 'verificationStep']).map((step, index) => `<li ${index + 1 === stage ? 'aria-current="step"' : ''}
      class="${index + 1 <= stage ? 'reached' : ''}"><span>${new Intl.NumberFormat(lang).format(index + 1)}</span>${txt(step)}</li>`).join('')}</ol>
    <h2 tabindex="-1" id="setup-title">${txt(setupTitle)}</h2></div>
    <button class="icon-button" data-action="close" aria-label="${txt('close')}" ${busyAction ? 'disabled' : ''}>${ico('close')}</button></div>
    <div class="dialog-body">${body}${dialogError ? `<p role="alert" class="notice warning">${txt(dialogError)}</p>` : ''}</div>
    <div class="dialog-foot">${footer}</div><div class="dialog-toast" id="dialog-toast" role="status"></div>`;
  if (focusTitle) $('#setup-title').focus();
}

function routeDefaults(mode) {
  return mode === 'dns' ? { ip: '', dns1: '', dns2: '', preset: '', enabled: false }
    : { ip: '', dns1: network?.dns?.[0] ?? '1.1.1.1',
      dns2: network?.dns ? network.dns[1] ?? '' : '1.0.0.1', preset: '', enabled: true };
}

function loadForwardDraft(forward = false) {
  cfg.forwardEnabled = forward || Boolean(cfg.dnsForward);
  cfg.forward1 = cfg.dnsForward?.dns1 ?? '';
  cfg.forward2 = cfg.dnsForward?.dns2 ?? '';
  cfg.forwardPreset = dnsPresets.find(item => item.dns1 === cfg.forward1 && item.dns2 === cfg.forward2)?.id ?? '';
}

function showWizard(step, trigger, device = null, mode = 'vpn', forward = false) {
  dialogTrigger = trigger?.dataset.action;
  if (device) selectProfile(device.id);
  cfg = device ? { ...device, mode: device.mode ?? 'vpn' }
    : { id: crypto.randomUUID(), name: '', type: 'xbox', mode, ...routeDefaults(mode) };
  loadForwardDraft(forward);
  routeDrafts = {};
  stage = step;
  dialogError = '';
  renderWizard();
  wizard.showModal();
  (forward ? $('#forward-dns-preset') : $('#setup-title'))?.focus();
}

function setStage(next) {
  stage = next;
  dialogError = '';
  renderWizard(true);
}

async function refresh(force = false) {
  if (scanning) return;
  scanning = true;
  lastScan = Date.now();
  if (force) render();
  try {
    const [seen, state, check] = await Promise.all([desktop?.inspect(), desktop?.status(),
      localCheck ? desktop?.deviceTestStatus?.() : null]);
    const nextError = seen?.error ?? (seen ? '' : 'unsupported');
    const changed = JSON.stringify(seen) !== JSON.stringify(network) || JSON.stringify(state) !== JSON.stringify(session)
      || loading || networkError !== nextError || JSON.stringify(check) !== JSON.stringify(localCheck);
    localCheck = check?.url ? check : null;
    if (egress && (seen?.route !== egress.route || seen?.tunnel?.ip !== (egress.tunnelIP ?? undefined)
      || seen?.lan?.ip !== (egress.localIP ?? undefined))) {
      egress = null;
      match = null;
    }
    if (gameResult?.tunnel && (seen?.route !== gameResult.tunnel.name || seen?.tunnel?.ip !== gameResult.tunnel.ip
      || JSON.stringify(seen?.dns) !== JSON.stringify(network?.dns))) {
      gameResult = { error: 'gameRouteChanged' };
    }
    const previous = session;
    if (seen && !seen.error) network = seen;
    else if (nextError) network = null;
    networkError = nextError;
    session = state?.phase ? state : { phase: 'idle', available: false };
    if (previous.revision !== session.revision || session.phase !== 'running') match = null;
    loading = false;
    if (previous.phase === 'running' && session.phase === 'paused') announce(t('pausedCopy'));
    if (force || changed) {
      scanning = false;
      render();
      if (wizard.open && stage !== 1 && (changed || force)) renderWizard();
    }
  } catch {
    loading = false;
    networkError = 'systemError';
    render();
  } finally { scanning = false; }
}

function selectProfile(id) {
  profile = profiles.find(item => item.id === id) || profiles[0] || null;
  save('selected-device', profile?.id || null);
}

function commitProfiles(next, id = profile?.id, resetMatch = true) {
  profiles = next;
  selectProfile(id);
  save('devices', profiles);
  if (resetMatch) match = null;
  render();
}

async function applyProfiles(next, name, id) {
  const clients = vpnClients(next);
  const changed = JSON.stringify(clients) !== JSON.stringify(vpnClients(profiles));
  if (changed && session.phase === 'running') {
    const result = await task(name, () => desktop.reconfigure(clients));
    if (!result?.ok) return false;
  }
  commitProfiles(next, id, changed);
  return true;
}

function capture(formName = 'device-form') {
  const form = document.getElementById(formName);
  if (!form) return;
  Object.assign(cfg, Object.fromEntries(new FormData(form)));
}

function validPublicInput(input) {
  const parts = input.trim().replace(/[۰-۹٠-٩]/g, digit => String(digit.charCodeAt(0) & 15)).split('.');
  if (parts.length !== 4 || parts.some(part => !/^(?:0|[1-9][0-9]{0,2})$/.test(part) || Number(part) > 255)) return null;
  return parts.join('.');
}

async function task(name, operation) {
  if (busyAction) return null;
  if (wizard.open) capture(stage === 1 ? 'device-form' : 'verify-form');
  busyAction = name;
  render();
  if (wizard.open) renderWizard();
  let result;
  try { result = await operation() ?? { error: 'systemError' }; }
  catch { result = { error: 'systemError' }; }
  busyAction = '';
  if (result.error) {
    if (wizard.open) dialogError = result.error;
    else announce(t(result.error));
  }
  render();
  if (wizard.open) {
    renderWizard();
    if (result.error) {
      const error = wizard.querySelector('[role="alert"]');
      error.tabIndex = -1;
      error.focus();
    }
  }
  return result;
}

async function navigate(name) {
  if (!Object.hasOwn(navigation, name)) return;
  if (page === name) return;
  page = name;
  render();
  $('#main').focus();
}

async function handle(name, button) {
  if (name.startsWith('nav-')) return navigate(name.slice(4));
  if (name.startsWith('pick-game-')) {
    const id = name.slice(10);
    if (!gameProfiles.some(game => game.id === id) || id === selectedGame) return;
    selectedGame = id;
    gameResult = null;
    save('game', selectedGame);
    render();
    return;
  }
  if (name.startsWith('game-link-')) return task(name, () => desktop.openGameLink({ game: selectedGame, link: name.slice(10) }));
  if (name.startsWith('copy-game-')) {
    const group = gameResult?.groups?.find(item => item.provider === name.slice(10));
    if (!group || !network?.tunnel || gameResult.tunnel.name !== network.route || gameResult.tunnel.ip !== network.tunnel.ip) return;
    const result = await task(name, () => desktop.copy(group.rows.map(row => row.server).join('\n')));
    if (result?.ok) announce(t('copied'));
    return;
  }
  if (name === 'game-check') {
    const game = selectedGame;
    gameResult = null;
    await task(name, async () => {
      const result = await desktop.gameCheck({ game, compare: compareGameDNS });
      if (game === selectedGame) gameResult = result;
      return result;
    });
    if (page === 'gaming' && document.activeElement === document.body) {
      $('[data-action="game-check"]')?.focus({ preventScroll: true });
    }
    return;
  }
  if (['set-en', 'set-fa', 'toggle-lang'].includes(name)) {
    lang = name === 'toggle-lang' ? (lang === 'en' ? 'fa' : 'en') : name.slice(4);
    save('lang', lang);
    render();
    return;
  }
  if (name === 'refresh') return refresh(true);
  if (name === 'toggle-updates') return acceptUpdateState(await desktop.updatePreference(!updateState.enabled));
  if (name === 'toggle-previews') return acceptUpdateState(await desktop.updatePreviews(!updateState.includePreviews));
  if (name === 'update-check') return acceptUpdateState(await desktop.updateCheck());
  if (name === 'open-releases') return task(name, () => desktop.openReleases());
  if (name.startsWith('community-')) return task(name, () => desktop.openCommunity(name.slice(10)));
  if (name === 'open-wallet' && selectedRoute) return task(name, () => desktop.openCommunity('wallet-' + selectedRoute));
  if (name === 'copy-donation') {
    const route = receiveRoutes.find(item => item.id === selectedRoute);
    if (route) {
      const result = await desktop.copy(route.address);
      announce(t(result?.ok ? 'copied' : 'systemError'));
    }
    return;
  }
  if (name === 'hotspot') return task(name, () => desktop.hotspot());
  if (name === 'open-setup') {
    if (supported && profiles.length < 16) showWizard(1, button);
    return;
  }
  if (name === 'add-dns') {
    if (profiles.length < 16 && !busyAction) showWizard(1, button, null, 'dns');
    return;
  }
  if (name === 'show-dns-guide') {
    const device = profile?.mode === 'dns' ? profile : profiles.find(item => item.mode === 'dns');
    if (device && !busyAction) showWizard(2, button, device);
    return;
  }
  if (name.startsWith('device-')) {
    const selected = profiles.find(item => item.id === button?.dataset.device);
    if (!selected || busyAction) return;
    if (name === 'device-guide') return showWizard(2, button, selected);
    if (name === 'device-edit') return showWizard(1, button, selected);
    if (name === 'device-forward' && supported && selected.mode !== 'dns') return showWizard(1, button, selected, 'vpn', true);
    if (name === 'device-remove' && window.confirm(t(selected.mode === 'dns' ? 'dnsRemoveConfirm' : 'removeDeviceConfirm'))) {
      await applyProfiles(profiles.filter(item => item.id !== selected.id), name);
    }
    if (name === 'device-toggle' && selected.mode !== 'dns') await applyProfiles(profiles.map(item => item.id === selected.id
      ? { ...item, enabled: !item.enabled } : item), name, selected.id);
    return;
  }
  if (name === 'open-verify' && bridgeDevice()?.enabled && session.phase === 'running') return showWizard(3, button, bridgeDevice());
  if (name === 'close' && !busyAction) return wizard.close();
  if (name === 'back') return setStage(stage - 1);
  if (name === 'verify-step') return setStage(3);
  if (name === 'next') {
    capture();
    dialogError = '';
    const validated = await task(name, () => desktop.validate({ ...cfg,
      dnsForward: cfg.mode !== 'dns' && cfg.forwardEnabled ? { dns1: cfg.forward1, dns2: cfg.forward2 } : undefined }));
    if (!validated || validated.error) return;
    const direct = cfg.mode === 'dns';
    const { ip = '', dns1, dns2 } = validated;
    if (!direct && vpnDevices(profiles).some(item => item.ip === ip && item.id !== cfg.id)) {
      dialogError = 'duplicateDevice';
      renderWizard();
      return;
    }
    const preset = direct && dnsPresets.find(item => item.dns1 === dns1 && item.dns2 === dns2 && item.id === cfg.preset);
    const saved = { id: cfg.id, name: String(cfg.name ?? '').trim().slice(0, 40), type: cfg.type, mode: cfg.mode,
      enabled: !direct && cfg.enabled === true, ip, dns1, dns2, preset: preset?.id ?? '' };
    if (validated.dnsForward) saved.dnsForward = validated.dnsForward;
    const next = profiles.some(item => item.id === saved.id)
      ? profiles.map(item => item.id === saved.id ? saved : item) : [...profiles, saved];
    if (await applyProfiles(next, 'save-device', saved.id)) {
      cfg = { ...saved };
      loadForwardDraft();
      setStage(2);
    }
    return;
  }
  if (name === 'start') {
    if (!profiles.length) return showWizard(1, button);
    const clients = vpnClients(profiles);
    if (!clients.some(item => item.enabled)) return announce(t('noEnabledDevices'));
    if (!session.relayAvailable && !wizard.open) {
      const forwards = vpnDevices(profiles).find(item => item.enabled && item.dnsForward);
      if (forwards) return showWizard(2, button, forwards);
    }
    if (!session.available && !wizard.open) return showWizard(2, button, bridgeDevice());
    dialogError = '';
    const result = await task(name, () => desktop.start({ devices: clients,
      local: network?.lan?.ip, tunnel: network?.tunnel?.name }));
    if (result?.ok) {
      match = null;
      egress = null;
      await refresh(true);
      announce(t('started'));
    }
    return;
  }
  if (name === 'open-mac-sharing') return task(name, () => desktop.openMacSharing());
  if (name === 'prepare-mac' && window.confirm(t('prepareConfirm'))) {
    const result = await task(name, () => desktop.prepareMac());
    await refresh(true);
    if (result?.ok) announce(t('macPrepared'));
    return;
  }
  if (name === 'connectivity') {
    const result = await task(name, () => desktop.connectivity());
    if (result && !result.error) { connectivity = result; render(); }
    return;
  }
  if (name === 'local-check') {
    dialogError = '';
    const result = await task(name, () => desktop.deviceTestStart(cfg));
    if (result?.url) { localCheck = result; renderWizard(); }
    return;
  }
  if (name === 'stop' || name === 'recover') {
    const result = await task(name, () => desktop[name]());
    await refresh(true);
    if (result?.ok) announce(t(name === 'stop' ? 'stopped' : 'restored'));
    return;
  }
  if (name === 'install') {
    const result = await task(name, () => desktop.install());
    if (result?.ok) announce(t('installerOpened'));
    return;
  }
  if (name === 'egress' || name === 'speed') {
    dialogError = '';
    const result = await task(name, () => name === 'egress'
      ? desktop.egress({ serverRegion: endpointLookup }) : desktop.speed());
    if (result && !result.error) {
      if (name === 'egress') {
        egress = result;
        match = null;
      } else {
        speed = result;
      }
      render();
      if (wizard.open) renderWizard();
    }
    return;
  }
  if (name === 'compare') {
    capture('verify-form');
    const device = validPublicInput(cfg.consoleIp || '');
    dialogError = !device ? 'invalidDevice' : !egress ? 'matchNeedsHost' : session.phase !== 'running' ? 'routeChanged' : '';
    match = dialogError ? null : { same: device === egress.ip, device: cfg.id, revision: session.revision };
    render();
    renderWizard();
    wizard.querySelector('[role="status"], [role="alert"]')?.scrollIntoView({ block: 'nearest' });
    return;
  }
  if (name.startsWith('copy-')) {
    const summary = [
      t('report'), t('sameWifi') + ' · ' + t(network?.lan ? 'present' : 'absent'),
      t('source') + ' · ' + t(network?.tunnel ? 'present' : 'absent'), t(statusView()[0])
    ].join('\n');
    const value = name === 'copy-local' ? localCheck?.url : name === 'copy-value' ? button.dataset.value : name === 'copy-config'
      ? detailsForDevice().map(([label, address]) => t(label) + '  ' + address).join('\n') : summary;
    try {
      const result = await desktop.copy(value);
      announce(t(result?.ok ? 'copied' : 'systemError'));
    } catch { announce(t('systemError')); }
  }
}

document.addEventListener('click', event => {
  const button = event.target.closest('button[data-action]');
  if (button) void handle(button.dataset.action, button);
});
wizard.addEventListener('input', event => {
  const { name, value } = event.target;
  if (!cfg || !name || ['mode', 'preset', 'forwardPreset'].includes(name)) return;
  cfg[name] = value;
  if (cfg.mode === 'dns' && cfg.preset && ['dns1', 'dns2'].includes(name)) {
    cfg.preset = '';
    $('#device-dns-preset').value = '';
    $('#device-dns-note').textContent = '';
  }
  if (cfg.forwardPreset && ['forward1', 'forward2'].includes(name)) {
    cfg.forwardPreset = '';
    $('#forward-dns-preset').value = '';
  }
});
wizard.addEventListener('change', event => {
  const { name, value } = event.target;
  if (!cfg || busyAction) return;
  if (event.target.id === 'forward-dns') {
    cfg.forwardEnabled = event.target.checked;
    renderWizard();
    $('#forward-dns')?.focus({ preventScroll: true });
  }
  if (name === 'forwardPreset') {
    const selected = dnsPresets.find(item => item.id === value);
    cfg.forwardPreset = selected?.id ?? '';
    if (selected) Object.assign(cfg, { forward1: selected.dns1, forward2: selected.dns2 });
    dialogError = '';
    renderWizard();
    $('#forward-dns-preset')?.focus({ preventScroll: true });
  }
  if (name === 'mode' && supported && ['dns', 'vpn'].includes(value) && value !== cfg.mode) {
    const { ip, dns1, dns2, preset, enabled } = cfg;
    routeDrafts[cfg.mode] = { ip, dns1, dns2, preset, enabled };
    Object.assign(cfg, routeDrafts[value] ?? routeDefaults(value), { mode: value });
    dialogError = '';
    renderWizard();
    $('#device-route-mode')?.focus({ preventScroll: true });
  }
  if (name === 'preset' && cfg.mode === 'dns') {
    const selected = dnsPresets.find(item => item.id === value);
    cfg.preset = selected?.id ?? '';
    if (selected) Object.assign(cfg, { dns1: selected.dns1, dns2: selected.dns2 });
    dialogError = '';
    renderWizard();
    $('#device-dns-preset')?.focus({ preventScroll: true });
  }
});
wizard.addEventListener('submit', event => {
  event.preventDefault();
  void handle(event.target.id === 'device-form' ? 'next' : 'compare');
});
wizard.addEventListener('cancel', event => {
  if (busyAction) event.preventDefault();
});
wizard.addEventListener('close', () => {
  cfg = null;
  if (dialogTrigger) document.querySelector(`[data-action="${CSS.escape(dialogTrigger)}"]`)?.focus();
});
function acceptUpdateState(value) {
  if (!value || typeof value.phase !== 'string') return;
  updateState = value;
  const overlay = $('#update-overlay');
  if (value.phase === 'installing') {
    overlay.innerHTML = `<img src="assets/mark.png" width="54" height="54" alt=""><h2 id="update-overlay-title">
      ${txt('updateInstalling')}</h2><progress aria-label="${txt('updateInstalling')}"></progress>`;
    if (!overlay.open) overlay.showModal();
  } else if (overlay.open) overlay.close();
  if (page === 'settings') render();
}
$('#update-overlay').addEventListener('cancel', event => event.preventDefault());
document.addEventListener('change', event => {
  if (event.target.id === 'endpoint-lookup') endpointLookup = event.target.checked;
  if (event.target.id === 'game-compare-dns') {
    compareGameDNS = event.target.checked;
    gameResult = null;
    render();
    $('#game-compare-dns')?.focus({ preventScroll: true });
  }
  if (event.target.id !== 'donation-route') return;
  selectedRoute = event.target.value;
  render();
  $('#donation-route')?.focus({ preventScroll: true });
});
desktop?.onUpdate?.(acceptUpdateState);
desktop?.updateStatus?.().then(acceptUpdateState).catch(() => {});
desktop?.supportRoutes?.().then(routes => {
  if (Array.isArray(routes)) receiveRoutes = routes;
  if (page === 'support') render();
}).catch(() => {});
desktop?.gameProfiles?.().then(items => {
  if (!Array.isArray(items)) return;
  gameProfiles = items;
  if (!gameProfiles.some(game => game.id === selectedGame)) selectedGame = gameProfiles[0]?.id;
  if (page === 'gaming') render();
}).catch(() => {});
desktop?.dnsPresets?.().then(items => {
  if (!Array.isArray(items)) return;
  dnsPresets = items;
  if (wizard.open && stage === 1 && (cfg?.mode === 'dns' || cfg?.forwardEnabled)) renderWizard();
}).catch(() => {});
render();
void refresh();
setInterval(() => {
  if (document.hidden || busyAction) return;
  const quickCheck = session.phase === 'running' || localCheck || page === 'diagnostics' || page === 'gaming';
  if (quickCheck || Date.now() - lastScan >= 15000) void refresh();
}, 4000);
document.addEventListener('visibilitychange', () => {
  if (!document.hidden && !busyAction) void refresh();
});
