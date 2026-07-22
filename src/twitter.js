import { TwitterApi } from "twitter-api-v2";
import { config } from "./config.js";

let client = null;

function getClient() {
  if (client) return client;
  const { apiKey, apiSecret, accessToken, accessSecret } = config.x;
  if (!apiKey || !apiSecret || !accessToken || !accessSecret) {
    return null; // X posting disabled — credentials not provided
  }
  client = new TwitterApi({
    appKey: apiKey,
    appSecret: apiSecret,
    accessToken,
    accessSecret,
  });
  return client;
}

export function formatTradeTweet({ action, symbol, amountInDisplay, amountOutDisplay, txHash, explorerBaseUrl, reason, dryRun }) {
  const verb = action === "BUY" ? "Bought" : "Sold";
  const tag = dryRun ? "[DRY RUN] " : "";
  const link = txHash ? `${explorerBaseUrl}/tx/${txHash}` : "";
  const lines = [
    `${tag}🤖 StonkBroker Agent: ${verb} ${symbol}`,
    `${amountInDisplay} → ${amountOutDisplay}`,
    reason ? `Why: ${reason}` : "",
    link,
  ].filter(Boolean);
  // Keep it well under the 280-char limit.
  return lines.join("\n").slice(0, 280);
}

export async function postTrade(text) {
  const c = getClient();
  if (!c) {
    console.log("[twitter] X credentials not set — skipping post. Tweet would have been:\n" + text);
    return null;
  }
  const { data } = await c.v2.tweet(text);
  console.log(`[twitter] Posted: https://x.com/i/web/status/${data.id}`);
  return data;
}
