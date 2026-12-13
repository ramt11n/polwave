const { contextBridge, ipcRenderer } = require('electron');

const channels = ['inspect', 'status', 'start', 'stop', 'recover', 'copy', 'install', 'egress', 'speed', 'validate', 'hotspot', 'updateStatus', 'updateCheck', 'updatePreference', 'updatePreviews', 'openReleases', 'supportRoutes', 'openCommunity', 'reconfigure', 'prepareMac', 'openMacSharing', 'connectivity', 'deviceTestStart', 'deviceTestStatus', 'gameProfiles', 'gameCheck', 'openGameLink', 'dnsPresets'];
const api = Object.fromEntries(channels.map(channel => [channel, argument => ipcRenderer.invoke('polwave:' + channel, argument)]));
function onUpdate(listener) {
  if (typeof listener !== 'function') return;
  ipcRenderer.on('polwave:updates', (_event, state) => listener(state));
}
contextBridge.exposeInMainWorld('bridge', Object.freeze({ ...api, onUpdate, platform: process.platform }));
