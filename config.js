// One codebase, two sites: the host name picks the network.
// The address is the same on both networks, but they are two separate contracts.
window.CAT_CONFIG = location.hostname.startsWith('cat-planet-defense-testnet')
  ? { contract: '0xC0e30C5025d318dED67cC5939f249a7fbdAdE493', testnet: true, solana: false }
  : { contract: '0xC0e30C5025d318dED67cC5939f249a7fbdAdE493', testnet: false, solana: true };
