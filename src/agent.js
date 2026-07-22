import { config } from "./config.js";

/**
 * Keeps a rolling in-memory price history and decides BUY / SELL / HOLD.
 * This is intentionally simple and transparent (a momentum threshold) so
 * behavior is predictable. If ANTHROPIC_API_KEY is set, the same history
 * is also handed to Claude to get a reasoned second opinion; Claude can
 * only ever pick from the same {BUY, SELL, HOLD} action set, and the
 * rule-based decision is used as the fallback if the model call fails.
 */
export class MomentumAgent {
  constructor({ maxHistory = 50 } = {}) {
    this.history = []; // [{ t, priceNative }]
    this.maxHistory = maxHistory;
  }

  recordPrice(priceNative) {
    this.history.push({ t: Date.now(), priceNative });
    if (this.history.length > this.maxHistory) this.history.shift();
  }

  ruleBasedDecision() {
    if (this.history.length < 2) {
      return { action: "HOLD", reason: "Not enough price history yet." };
    }
    const first = this.history[0].priceNative;
    const last = this.history[this.history.length - 1].priceNative;
    const moveBps = ((last - first) / first) * 10_000;

    if (moveBps >= config.minMoveBpsToAct) {
      return {
        action: "BUY",
        reason: `${config.stockTokenSymbol} up ${moveBps.toFixed(0)}bps over the window — momentum buy.`,
      };
    }
    if (moveBps <= -config.minMoveBpsToAct) {
      return {
        action: "SELL",
        reason: `${config.stockTokenSymbol} down ${moveBps.toFixed(0)}bps over the window — momentum exit.`,
      };
    }
    return {
      action: "HOLD",
      reason: `${config.stockTokenSymbol} moved only ${moveBps.toFixed(0)}bps — below the ${config.minMoveBpsToAct}bps threshold.`,
    };
  }

  async decide() {
    const ruleDecision = this.ruleBasedDecision();
    if (!config.anthropicApiKey) return ruleDecision;

    try {
      const claudeDecision = await this.#askClaude(ruleDecision);
      return claudeDecision ?? ruleDecision;
    } catch (err) {
      console.warn(`[agent] Claude reasoning failed, using rule-based decision: ${err.message}`);
      return ruleDecision;
    }
  }

  async #askClaude(ruleDecision) {
    const res = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-api-key": config.anthropicApiKey,
        "anthropic-version": "2023-06-01",
      },
      body: JSON.stringify({
        model: "claude-sonnet-4-6",
        max_tokens: 300,
        system:
          "You are a cautious trading agent for a single tokenized-stock position. " +
          "Reply with ONLY a JSON object: {\"action\":\"BUY\"|\"SELL\"|\"HOLD\",\"reason\":\"<short reason>\"}. " +
          "No prose, no markdown fences.",
        messages: [
          {
            role: "user",
            content: JSON.stringify({
              symbol: config.stockTokenSymbol,
              priceHistoryNative: this.history,
              ruleBasedSuggestion: ruleDecision,
            }),
          },
        ],
      }),
    });

    if (!res.ok) throw new Error(`Anthropic API returned ${res.status}`);
    const data = await res.json();
    const text = (data.content || []).map((b) => b.text || "").join("");
    const parsed = JSON.parse(text.trim());
    if (!["BUY", "SELL", "HOLD"].includes(parsed.action)) {
      throw new Error(`Model returned invalid action: ${parsed.action}`);
    }
    return parsed;
  }
}
