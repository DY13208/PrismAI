import {sha256} from '@noble/hashes/sha2.js'
import {bytesToHex} from '@noble/hashes/utils.js'

// Web Crypto is unavailable on HTTP NAS origins. Both paths must match the
// lowercase SHA-256 hex digest checked by the server for the same ZIP bytes.
export async function packageHash(input: Blob | Uint8Array<ArrayBuffer>): Promise<string> {
  const bytes = input instanceof Blob ? new Uint8Array(await input.arrayBuffer()) : input
  const subtle = globalThis.crypto?.subtle
  const digest = subtle
    ? new Uint8Array(await subtle.digest('SHA-256', bytes))
    : sha256(bytes)
  return bytesToHex(digest)
}
