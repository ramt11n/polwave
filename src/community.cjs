const rawRoutes = require('./support/receiving.json');
const { repository } = require('./release-feed.cjs');

const routeId = /^[a-z0-9-]+$/;
const ids = new Set();
const routes = Object.freeze(rawRoutes.map(entry => {
  const { id, asset, network, standard, address, assetId } = entry;
  if (typeof id !== 'string' || !routeId.test(id) || ids.has(id)
    || !/^[A-Z0-9]{2,12}$/.test(asset) || typeof network !== 'string' || !network
    || typeof standard !== 'string' || !standard || !/^[A-Za-z0-9_:.-]{20,180}$/.test(address)
    || !/^c\d+(_t[A-Za-z0-9]+)?$/.test(assetId)) throw new Error('Invalid public receiving route');
  ids.add(id);
  return Object.freeze({ id, asset, network, standard, address, assetId });
}));

const links = Object.freeze({
  source: repository,
  report: repository + '/issues/new/choose',
  feedback: 'mailto:plivvi.pages@gmail.com?subject=Polwave%20feedback',
  maker: 'https://github.com/ramt11n',
  plivvi: 'https://plivvi.pages.dev/support/'
});

function walletUrl(route) {
  const url = new URL('https://link.trustwallet.com/send');
  url.searchParams.set('asset', route.assetId);
  url.searchParams.set('address', route.address);
  return url.href;
}

function externalTarget(action) {
  if (typeof action !== 'string') return null;
  if (Object.hasOwn(links, action)) return links[action];
  if (!action.startsWith('wallet-')) return null;
  const route = routes.find(item => item.id === action.slice(7));
  return route ? walletUrl(route) : null;
}

module.exports = { routes, walletUrl, externalTarget };
