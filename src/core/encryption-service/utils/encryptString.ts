import {Buffer} from "buffer";
import {cipher, ciphertextPrefix} from "./cipher";

export function encryptString(value: string, key: Uint8Array): string {
    const encrypted = cipher(key).encrypt(new TextEncoder().encode(value));
    return ciphertextPrefix + Buffer.from(encrypted).toString("base64");
}
