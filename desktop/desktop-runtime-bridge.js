(() => {
  if (!window.bithashDesktop?.isNativeDesktop) return;

  const walletByRdns = {
    'io.metamask': 'metamask',
    'com.trustwallet.app': 'trust',
    'app.phantom': 'phantom',
    'me.rainbow': 'rainbow'
  };

  const providers = new Map();

  const openWalletUri = async (walletType, uri) => {
    if (!uri) throw new Error('WalletConnect did not provide a connection URI.');
    const deepLink = typeof window.openDeepLink === 'function'
      ? window.openDeepLink(walletType, uri)
      : `https://walletconnect.com/wc?uri=${encodeURIComponent(uri)}`;

    if (window.bithashDesktop?.openWeb3Link) {
      await window.bithashDesktop.openWeb3Link(deepLink);
    } else {
      window.open(deepLink, '_blank', 'noopener,noreferrer');
    }
  };

  const ensureWalletConnectSession = async walletType => {
    const getProvider = window.getWalletConnectProvider;
    if (typeof getProvider !== 'function') {
      throw new Error('WalletConnect is not available in this desktop build.');
    }

    const provider = await getProvider(walletType);
    if (!provider) throw new Error(`Unable to initialize ${walletType}.`);
    if (provider.session) return provider;

    let uri = null;
    let resolveUri;
    const uriPromise = new Promise(resolve => { resolveUri = resolve; });
    const onUri = value => {
      uri = value;
      resolveUri(value);
    };

    provider.once?.('display_uri', onUri);
    try {
      const connectPromise = provider.connect();
      await Promise.race([
        uriPromise,
        new Promise((_, reject) => setTimeout(() => reject(new Error('Wallet connection timed out.')), 15000))
      ]);
      await openWalletUri(walletType, uri);
      await connectPromise;
      return provider;
    } finally {
      provider.off?.('display_uri', onUri);
    }
  };

  const createDesktopProvider = walletType => {
    if (providers.has(walletType)) return providers.get(walletType);

    const proxy = {
      __bithashDesktopWallet: true,
      __walletType: walletType,
      isMetaMask: walletType === 'metamask',
      isTrust: walletType === 'trust',
      isTrustWallet: walletType === 'trust',
      isPhantom: walletType === 'phantom',
      isRainbow: walletType === 'rainbow',
      request: async args => {
        const method = args?.method;
        let provider = await window.getWalletConnectProvider(walletType);

        if (!provider) throw new Error(`Unable to initialize ${walletType}.`);

        if (!provider.session && (
          method === 'eth_requestAccounts' ||
          method === 'eth_sendTransaction' ||
          method === 'personal_sign' ||
          method === 'eth_signTypedData' ||
          method === 'eth_signTypedData_v4'
        )) {
          provider = await ensureWalletConnectSession(walletType);
        }

        return provider.request(args);
      },
      on: (event, handler) => {
        window.getWalletConnectProvider(walletType).then(provider => provider?.on?.(event, handler));
        return proxy;
      },
      once: (event, handler) => {
        window.getWalletConnectProvider(walletType).then(provider => provider?.once?.(event, handler));
        return proxy;
      },
      off: (event, handler) => {
        window.getWalletConnectProvider(walletType).then(provider => provider?.off?.(event, handler));
        return proxy;
      }
    };

    providers.set(walletType, proxy);
    return proxy;
  };

  const originalGetProviderByRDNS = window.getProviderByRDNS;
  window.getProviderByRDNS = function(targetRdns) {
    const existing = typeof originalGetProviderByRDNS === 'function'
      ? originalGetProviderByRDNS(targetRdns)
      : null;
    if (existing) return existing;

    const walletType = walletByRdns[targetRdns];
    if (!walletType) return null;

    return {
      provider: createDesktopProvider(walletType),
      info: {
        rdns: targetRdns,
        name: walletType === 'metamask'
          ? 'MetaMask'
          : walletType === 'trust'
            ? 'Trust Wallet'
            : walletType === 'phantom'
              ? 'Phantom'
              : 'Rainbow'
      }
    };
  };

  window.bithashDesktopWeb3 = Object.freeze({
    enabled: true,
    openWalletConnect: openWalletUri,
    ensureSession: ensureWalletConnectSession
  });
})();
