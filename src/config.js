import "dotenv/config";

function required(name) {
  const v = process.env[name];
  if (v === undefined || v === "") {
    throw new Error(
      `Missing required env var ${name}. Copy .env.example to .env and fill it in.`
    );
  }
  return v;
}

function bool(name, fallback) {
  const v = process.env[name];
  if (v === undefined) return fallback;
  return v.toLowerCase() === "true";
}

export const config = {
  rpcUrl: required("RPC_URL"),
  chainId: Number(process.env.CHAIN_ID || 4663),

  ownerPrivateKey: required("OWNER_PRIVATE_KEY"),

  nftAddress: required("STONKBROKER_NFT_ADDRESS"),
  tokenId: required("STONKBROKER_TOKEN_ID"),

  registryAddress:
    process.env.ERC6551_REGISTRY_ADDRESS ||
    "0x000000006551c19487814612e58FE06813775D5",
  accountImplementation: required("ERC6551_ACCOUNT_IMPLEMENTATION"),
  salt:
    process.env.ERC6551_SALT ||
    "0x0000000000000000000000000000000000000000000000000000000000000",

  swapRouterAddress: required("SWAP_ROUTER_ADDRESS"),
  quoterAddress: required("QUOTER_ADDRESS"),
  wrappedNativeAddress: required("WRAPPED_NATIVE_ADDRESS"),
  poolFeeTier: Number(process.env.POOL_FEE_TIER || 3000),

  stockTokenAddress: required("STOCK_TOKEN_ADDRESS"),
  stockTokenSymbol: process.env.STOCK_TOKEN_SYMBOL || "STOCK",
  stockTokenDecimals: Number(process.env.STOCK_TOKEN_DECIMALS || 18),

  tradeSizeNative: process.env.TRADE_SIZE_NATIVE || "0.01",
  maxTradeSizeNative: process.env.MAX_TRADE_SIZE_NATIVE || "0.05",
  slippageBps: Number(process.env.SLIPPAGE_BPS || 100),
  pollIntervalSeconds: Number(process.env.POLL_INTERVAL_SECONDS || 300),
  minMoveBpsToAct: Number(process.env.MIN_MOVE_BPS_TO_ACT || 150),

  dryRun: bool("DRY_RUN", true),

  anthropicApiKey: process.env.ANTHROPIC_API_KEY || null,

  x: {
    apiKey: process.env.X_API_KEY || null,
    apiSecret: process.env.X_API_SECRET || null,
    accessToken: process.env.X_ACCESS_TOKEN || null,
    accessSecret: process.env.X_ACCESS_SECRET || null,
  },
};

// Hard guardrail: never let a misconfigured .env trade more than the cap,
// no matter what the agent or a bug decides.
if (Number(config.tradeSizeNative) > Number(config.maxTradeSizeNative)) {
  throw new Error(
    `TRADE_SIZE_NATIVE (${config.tradeSizeNative}) exceeds MAX_TRADE_SIZE_NATIVE (${config.maxTradeSizeNative}). Refusing to start.`
  );
}
