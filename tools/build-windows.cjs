const { Arch, Platform, build } = require('electron-builder');
const { langIdToName } = require('app-builder-lib/out/util/langs');

// The pinned NSIS distribution names its locale file Farsi.nlf.
langIdToName.fa = 'Farsi';

const config = {};
if (process.env.POLWAVE_ELECTRON_DIST) config.electronDist = process.env.POLWAVE_ELECTRON_DIST;
if (process.platform !== 'win32') config.win = { signAndEditExecutable: false };

build({ targets: Platform.WINDOWS.createTarget(['nsis'], Arch.x64), publish: 'never', config })
  .catch(error => {
    console.error(error);
    process.exitCode = 1;
  });
