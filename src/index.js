import { ethers } from "ethers";
import { config } from "./config.js";
import {
  getProvider,
  getOwnerSigner,
  getTokenBoundAccount,
  assertOwnsNft,
  ensureAccountDeployed,
} from "./wallet.js";
import { getQuote, getStockTokenBalance, getNativeBalance, executeTrade } from "./trader.js";
import { MomentumAgent } from "./agent.js";
import { formatTradeTweet, postTrade } from "./twitter.js";

const EXPLORER_BASE_URL = "https://robinhoodchain.blockscout.com";

const args = process.argv.slice(2);
const RUN_ONCE = args.includes("--once");
const STATUS_ONLY = args.includes("--status");

async function main() {
  console.log(`Starting StonkBroker Agent — dryRun=${config.dryRun}`);
  const provider = getProvider();
  const ownerSigner = getOwnerSigner(provider);

  await assertOwnsNft(provider, await ownerSigner.getAddress());
  const { address: tbaAddress, contract: tbaContract } = await getTokenBoundAccount(provider);
  console.log(`StonkBroker #${config.tokenId} token-bound wallet: ${tbaAddress}`);

  if (!config.dryRun) {
    const deployed = await ensureAccountDeployed(provider, ownerSigner);
    if (deployed) console.log("Token-bound account deployed on-chain.");
  }

  if (STATUS_ONLY) {
    const native = await getNativeBalance(provider, tbaAddress);
    const stock = await getStockTokenBalance(provider, tbaAddress);
    console.log(`Native balance:  ${ethers.formatEther(native)}`);
    console.log(`${config.stockTokenSymbol} balance: ${ethers.formatUnits(stock, config.stockTokenDecimals)}`);
    return;
  }

  const agent = new MomentumAgent();

  const tick = async () => {
    try {
      await runOnce({ provider, ownerSigner, tbaAddress, tbaContract, agent });
    } catch (err) {
      console.error(`[tick] error: ${err.message}`);
    }
  };

  await tick();
  if (RUN_ONCE) return;

  setInterval(tick, config.pollIntervalSeconds * 1000);
}

async function runOnce({ provider, ownerSigner, tbaAddress, tbaContract, agent }) {
  const oneUnit = ethers.parseEther("1");
  const priceOut = await getQuote(provider, {
    quoterAddress: config.quoterAddress,
    amountInWei: oneUnit,
    tokenIn: config.wrappedNativeAddress,
    tokenOut: config.stockTokenAddress,
  });
  const priceNative = Number(ethers.formatUnits(priceOut, config.stockTokenDecimals));
  agent.recordPrice(priceNative);
  console.log(`[price] 1 native ≈ ${priceNative} ${config.stockTokenSymbol}`);

  const decision = await agent.decide();
  console.log(`[agent] ${decision.action} — ${decision.reason}`);

  if (decision.action === "HOLD") return;

  const amountInWei =
    decision.action === "BUY"
      ? ethers.parseEther(config.tradeSizeNative)
      : await sellSizeInStockToken(provider, tbaAddress);

  if (decision.action === "SELL" && amountInWei === 0n) {
    console.log("[trade] Nothing to sell — no stock token balance.");
    return;
  }

  const expectedOut = await getQuote(provider, {
    quoterAddress: config.quoterAddress,
    amountInWei,
    tokenIn: decision.action === "BUY" ? config.wrappedNativeAddress : config.stockTokenAddress,
    tokenOut: decision.action === "BUY" ? config.stockTokenAddress : config.wrappedNativeAddress,
  });

  let txHash = null;
  if (config.dryRun) {
    console.log(`[trade] DRY RUN — would ${decision.action} now.`);
  } else {
    const receipts = await executeTrade({
      provider,
      ownerSigner,
      tbaAddress,
      tbaContract,
      action: decision.action,
      amountInWei,
      expectedAmountOut: expectedOut,
    });
    txHash = receipts[receipts.length - 1]?.hash ?? null;
    console.log(`[trade] Executed ${decision.action}: ${txHash}`);
  }

  const amountInDisplay =
    decision.action === "BUY"
      ? `${ethers.formatEther(amountInWei)} native`
      : `${ethers.formatUnits(amountInWei, config.stockTokenDecimals)} ${config.stockTokenSymbol}`;
  const amountOutDisplay =
    decision.action === "BUY"
      ? `${ethers.formatUnits(expectedOut, config.stockTokenDecimals)} ${config.stockTokenSymbol}`
      : `${ethers.formatEther(expectedOut)} native`;

  const tweet = formatTradeTweet({
    action: decision.action,
    symbol: config.stockTokenSymbol,
    amountInDisplay,
    amountOutDisplay,
    txHash,
    explorerBaseUrl: EXPLORER_BASE_URL,
    reason: decision.reason,
    dryRun: config.dryRun,
  });

  await postTrade(tweet);
}

async function sellSizeInStockToken(provider, tbaAddress) {
  const balance = await getStockTokenBalance(provider, tbaAddress);
  // Sell a fixed fraction of the position per trade rather than the whole
  // bag at once — keeps a single bad signal from fully closing the book.
  return balance / 4n;
}

main().catch((err) => {
  console.error(`Fatal: ${err.message}`);
  process.exit(1);
});
