# StonkBroker Agent

Connects a **StonkBroker** NFT's ERC-6551 token-bound wallet to an autonomous
trading agent, trades a tokenized stock on **Robinhood Chain**, and posts
every trade to **X**.

```
Owner EOA ──controls──▶ StonkBroker NFT ──ERC-6551──▶ Token Bound Wallet
                                                            │
                                                            ▼
                                          Uniswap on Robinhood Chain (swap)
                                                            │
                                                            ▼
                                                 Agent decides BUY/SELL/HOLD
                                                            │
                                                            ▼
                                                     Tweet posted to X
```

## How it works

1. **Wallet** (`src/wallet.js`) — resolves the ERC-6551 Token Bound Account
   (TBA) address for your StonkBroker NFT via the canonical ERC-6551
   registry, and confirms your signing key actually owns the NFT before
   doing anything.
2. **Agent** (`src/agent.js`) — tracks a rolling price window for the
   configured stock token and decides `BUY` / `SELL` / `HOLD` using a
   transparent momentum rule. If you set `ANTHROPIC_API_KEY`, the same data
   is also given to Claude for a reasoned decision (still constrained to the
   same three actions), with the rule-based call as a safe fallback.
3. **Trader** (`src/trader.js`) — quotes and executes swaps through Uniswap
   (the primary public AMM on Robinhood Chain), routed **through the TBA's
   `execute()`** so the wallet itself — not your EOA — holds and moves the
   assets.
4. **Twitter** (`src/twitter.js`) — posts a short trade summary (action,
   amounts, reasoning, tx link) to X after every executed trade.
5. **index.js** ties it together in a poll loop (`POLL_INTERVAL_SECONDS`).

## Setup

```bash
npm install
cp .env.example .env
```

Fill in `.env`:

| Variable | Where to get it |
|---|---|
| `OWNER_PRIVATE_KEY` | A fresh signing wallet that **owns** the StonkBroker NFT. Never reuse your main wallet's key. |
| `STONKBROKER_NFT_ADDRESS`, `STONKBROKER_TOKEN_ID` | The collection contract + the specific broker you own. |
| `ERC6551_ACCOUNT_IMPLEMENTATION` | The account implementation StonkBrokers deployed against (check the mint contract / explorer for the NFT — implementations vary by collection, unlike the registry, which is the same address on every chain). |
| `SWAP_ROUTER_ADDRESS`, `QUOTER_ADDRESS`, `WRAPPED_NATIVE_ADDRESS` | Uniswap's official Robinhood Chain deployment addresses ([docs.uniswap.org](https://docs.uniswap.org)) — **verify on [robinhoodchain.blockscout.com](https://robinhoodchain.blockscout.com) before funding anything.** |
| `STOCK_TOKEN_ADDRESS` | The tokenized stock's contract address (e.g. onchain NVDA), from the Robinhood Wallet app or the explorer. |
| `X_API_KEY` / `X_API_SECRET` / `X_ACCESS_TOKEN` / `X_ACCESS_SECRET` | An X developer app with **read+write** user-context OAuth 1.0a credentials ([developer.x.com](https://developer.x.com)). |
| `ANTHROPIC_API_KEY` | Optional — lets Claude reason about each trade. |

⚠️ **This repo intentionally does not hardcode router/token contract
addresses.** Contract addresses control where your funds go — always verify
them yourself against Robinhood Chain's block explorer or Uniswap's official
docs before putting a real key in `.env`.

## Run

```bash
# Dry run (default) — quotes prices, makes decisions, logs what it WOULD do,
# and tweets with a "[DRY RUN]" tag. No transactions are broadcast.
npm run once

# Check current balances of the token-bound wallet
npm run status

# Continuous loop
npm start
```

To go live, set `DRY_RUN=false` in `.env` only once you've verified every
address above and tested with a small `TRADE_SIZE_NATIVE`.

## Safety guardrails built in

- Refuses to start if `TRADE_SIZE_NATIVE > MAX_TRADE_SIZE_NATIVE`.
- Refuses to trade if `OWNER_PRIVATE_KEY` doesn't currently own the NFT.
- Defaults to `DRY_RUN=true`.
- Sells only a quarter of the stock-token position per SELL signal, so one
  bad signal can't dump the whole bag.
- Slippage-protected swaps (`SLIPPAGE_BPS`, default 1%).

## Files

```
src/config.js    env loading + validation + hard limits
src/abis.js      ERC-6551, ERC-20, Uniswap V3 SwapRouter/Quoter ABIs
src/wallet.js    TBA resolution, ownership check, on-chain account deploy
src/trader.js    price quoting + swap execution routed through the TBA
src/agent.js     BUY/SELL/HOLD decision logic (rule-based + optional Claude)
src/twitter.js   posts trade summaries to X
src/index.js     entrypoint / poll loop
```
