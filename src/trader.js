import { ethers } from "ethers";
import { config } from "./config.js";
import {
  ERC20_ABI,
  SWAP_ROUTER_ABI,
  QUOTER_ABI,
  OP_CALL,
} from "./abis.js";

const ERC20_IFACE = new ethers.Interface(ERC20_ABI);
const ROUTER_IFACE = new ethers.Interface(SWAP_ROUTER_ABI);

/**
 * Reads the current price of the stock token in native-token terms by
 * quoting a fixed small swap. Uses a Uniswap V3 QuoterV2-style contract.
 * QUOTER_ADDRESS defaults to the router's pairing quoter if you set one;
 * most Uniswap deployments ship Quoter alongside SwapRouter.
 */
export async function getQuote(provider, { quoterAddress, amountInWei, tokenIn, tokenOut }) {
  const quoter = new ethers.Contract(quoterAddress, QUOTER_ABI, provider);
  const result = await quoter.quoteExactInputSingle.staticCall({
    tokenIn,
    tokenOut,
    amountIn: amountInWei,
    fee: config.poolFeeTier,
    sqrtPriceLimitX96: 0n,
  });
  return result.amountOut ?? result[0];
}

export async function getStockTokenBalance(provider, tbaAddress) {
  const token = new ethers.Contract(config.stockTokenAddress, ERC20_ABI, provider);
  return token.balanceOf(tbaAddress);
}

export async function getNativeBalance(provider, tbaAddress) {
  return provider.getBalance(tbaAddress);
}

function minOut(amountOut, slippageBps) {
  const bps = BigInt(10_000 - slippageBps);
  return (amountOut * bps) / 10_000n;
}

/**
 * Executes a BUY (native -> stock token) or SELL (stock token -> native)
 * swap. Every on-chain call is routed through the TBA's `execute` so the
 * token-bound wallet — not the owner EOA — holds and moves the assets.
 */
export async function executeTrade({
  provider,
  ownerSigner,
  tbaAddress,
  tbaContract,
  action, // "BUY" | "SELL"
  amountInWei,
  expectedAmountOut,
}) {
  const tbaWithSigner = tbaContract.connect(ownerSigner);
  const deadline = Math.floor(Date.now() / 1000) + 600;
  const amountOutMinimum = minOut(expectedAmountOut, config.slippageBps);

  const receipts = [];

  if (action === "BUY") {
    // 1. Wrap native -> WETH-equivalent isn't needed if the router accepts
    //    native value directly (Uniswap V3 SwapRouter does via `payable`).
    const swapCalldata = ROUTER_IFACE.encodeFunctionData("exactInputSingle", [
      {
        tokenIn: config.wrappedNativeAddress,
        tokenOut: config.stockTokenAddress,
        fee: config.poolFeeTier,
        recipient: tbaAddress,
        deadline,
        amountIn: amountInWei,
        amountOutMinimum,
        sqrtPriceLimitX96: 0n,
      },
    ]);

    const tx = await tbaWithSigner.execute(
      config.swapRouterAddress,
      amountInWei, // native value forwarded with the call
      swapCalldata,
      OP_CALL
    );
    receipts.push(await tx.wait());
  } else if (action === "SELL") {
    // 1. Approve the router to pull the stock token out of the TBA.
    const approveCalldata = ERC20_IFACE.encodeFunctionData("approve", [
      config.swapRouterAddress,
      amountInWei,
    ]);
    const approveTx = await tbaWithSigner.execute(
      config.stockTokenAddress,
      0n,
      approveCalldata,
      OP_CALL
    );
    receipts.push(await approveTx.wait());

    // 2. Swap stock token -> native.
    const swapCalldata = ROUTER_IFACE.encodeFunctionData("exactInputSingle", [
      {
        tokenIn: config.stockTokenAddress,
        tokenOut: config.wrappedNativeAddress,
        fee: config.poolFeeTier,
        recipient: tbaAddress,
        deadline,
        amountIn: amountInWei,
        amountOutMinimum,
        sqrtPriceLimitX96: 0n,
      },
    ]);
    const swapTx = await tbaWithSigner.execute(
      config.swapRouterAddress,
      0n,
      swapCalldata,
      OP_CALL
    );
    receipts.push(await swapTx.wait());
  } else {
    throw new Error(`Unknown action: ${action}`);
  }

  return receipts;
}
