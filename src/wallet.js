import { ethers } from "ethers";
import { config } from "./config.js";
import { ERC6551_REGISTRY_ABI, ERC6551_ACCOUNT_ABI, ERC721_ABI } from "./abis.js";

export function getProvider() {
  return new ethers.JsonRpcProvider(config.rpcUrl, config.chainId);
}

export function getOwnerSigner(provider) {
  return new ethers.Wallet(config.ownerPrivateKey, provider);
}

/**
 * Resolves the ERC-6551 Token Bound Account address for the configured
 * StonkBroker NFT (deterministic — no chain state needed to compute it,
 * but we ask the registry directly so we inherit whatever implementation
 * it actually points at).
 */
export async function getTokenBoundAccount(provider) {
  const registry = new ethers.Contract(
    config.registryAddress,
    ERC6551_REGISTRY_ABI,
    provider
  );

  const tbaAddress = await registry.account(
    config.accountImplementation,
    config.salt,
    config.chainId,
    config.nftAddress,
    config.tokenId
  );

  const account = new ethers.Contract(tbaAddress, ERC6551_ACCOUNT_ABI, provider);
  return { address: tbaAddress, contract: account };
}

/** Confirms the signer we're about to trade with actually owns the NFT. */
export async function assertOwnsNft(provider, signerAddress) {
  const nft = new ethers.Contract(config.nftAddress, ERC721_ABI, provider);
  const owner = await nft.ownerOf(config.tokenId);
  if (owner.toLowerCase() !== signerAddress.toLowerCase()) {
    throw new Error(
      `OWNER_PRIVATE_KEY (${signerAddress}) does not own StonkBroker #${config.tokenId} (owned by ${owner}). Refusing to trade.`
    );
  }
}

/**
 * Deploys the Token Bound Account on-chain if it doesn't have code yet.
 * (The address is valid/usable before deployment for receiving assets, but
 * `execute` calls require the account contract to actually be deployed.)
 */
export async function ensureAccountDeployed(provider, ownerSigner) {
  const code = await provider.getCode(
    (await getTokenBoundAccount(provider)).address
  );
  if (code !== "0x") return false; // already deployed

  const registry = new ethers.Contract(
    config.registryAddress,
    ERC6551_REGISTRY_ABI,
    ownerSigner
  );
  const tx = await registry.createAccount(
    config.accountImplementation,
    config.salt,
    config.chainId,
    config.nftAddress,
    config.tokenId
  );
  await tx.wait();
  return true;
}
