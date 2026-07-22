// Minimal ABIs — only the functions this program actually calls.

export const ERC6551_REGISTRY_ABI = [
  "function account(address implementation, bytes32 salt, uint256 chainId, address tokenContract, uint256 tokenId) external view returns (address)",
  "function createAccount(address implementation, bytes32 salt, uint256 chainId, address tokenContract, uint256 tokenId) external returns (address)",
];

// IERC6551Account + IERC6551Executable — the token-bound wallet itself.
export const ERC6551_ACCOUNT_ABI = [
  "function execute(address to, uint256 value, bytes calldata data, uint8 operation) external payable returns (bytes memory)",
  "function owner() external view returns (address)",
  "function token() external view returns (uint256 chainId, address tokenContract, uint256 tokenId)",
  "function isValidSigner(address signer, bytes calldata context) external view returns (bytes4)",
];

export const ERC721_ABI = [
  "function ownerOf(uint256 tokenId) external view returns (address)",
];

export const ERC20_ABI = [
  "function balanceOf(address account) external view returns (uint256)",
  "function decimals() external view returns (uint8)",
  "function symbol() external view returns (string)",
  "function allowance(address owner, address spender) external view returns (uint256)",
  "function approve(address spender, uint256 amount) external returns (bool)",
  "function transfer(address to, uint256 amount) external returns (bool)",
];

// Uniswap V3 SwapRouter (the AMM Uniswap docs list as live on Robinhood Chain).
export const SWAP_ROUTER_ABI = [
  "function exactInputSingle((address tokenIn,address tokenOut,uint24 fee,address recipient,uint256 deadline,uint256 amountIn,uint256 amountOutMinimum,uint160 sqrtPriceLimitX96)) external payable returns (uint256 amountOut)",
];

// Uniswap V3 Quoter (view-only pricing, for the agent's price feed).
export const QUOTER_ABI = [
  "function quoteExactInputSingle((address tokenIn,address tokenOut,uint256 amountIn,uint24 fee,uint160 sqrtPriceLimitX96)) external returns (uint256 amountOut,uint160 sqrtPriceX96After,uint32 initializedTicksCrossed,uint256 gasEstimate)",
];

export const WNATIVE_ABI = [
  "function deposit() external payable",
  "function withdraw(uint256) external",
  ...ERC20_ABI,
];

// operation = 0 => CALL (standard). 1 = DELEGATECALL, 2 = CREATE, 3 = CREATE2.
export const OP_CALL = 0;
