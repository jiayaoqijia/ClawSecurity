import { createPublicClient, http, type Chain, type Transport } from "viem";
import type { PublicClient } from "viem";
import { base } from "viem/chains";

function getRpcUrl(): string {
  return process.env["CRYPTO_RPC_URL"] ?? "https://mainnet.base.org";
}

let _client: PublicClient<Transport, Chain> | undefined;

export function getCryptoClient(): PublicClient<Transport, Chain> {
  if (!_client) {
    _client = createPublicClient({
      chain: base,
      transport: http(getRpcUrl()),
    }) as PublicClient<Transport, Chain>;
  }
  return _client;
}
