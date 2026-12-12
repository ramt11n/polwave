# Support and feedback

Polwave’s **Support** screen offers GitHub starring, a public issue chooser, private email feedback, and optional donations. Opening an issue or email link leaves the final report and submission with the user. The app copies redacted diagnostic summaries from Diagnostics on request.

The 14 public receiving routes are the same entries Plivvi publishes, including the five USDT networks. Polwave’s route picker starts empty. Selecting a route reveals its asset, network, public address, offline QR, and matching Trust Wallet link. The user chooses any amount and confirms the destination and network in the wallet. Polwave stores no wallet credentials and performs no transaction.

The source review scanned every line in Plivvi’s 235 tracked UTF-8 files at the checked commit, excluding 63 binary or non-UTF-8 files from text scanning. Relevant implementations and documentation were read directly, including donation routes, post-export support, the public and private reporting paths, and contact links. Polwave uses its own Support UI and issue tracker and carries over the published receiving data and maker contact. [Plivvi source](https://github.com/ramt11n/plivvi/tree/141e32c942b86202e8e4b20a8738499db59ff655) · [Plivvi support](https://plivvi.pages.dev/support/)

[See the Support screen](images/support.png).

Update `src/support/receiving.json` only with owner-confirmed public receiving routes. Run `node tools/draw-support-qr.cjs` after changing those routes. The generated codes contain the same Trust Wallet asset ID and receiving address as the in-app link.
