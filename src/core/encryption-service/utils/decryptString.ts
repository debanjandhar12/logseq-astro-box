import {Buffer} from "buffer";
import {cipher, ciphertextPrefix} from "./cipher";

export function decryptString(value: string, key: Uint8Array): string {
    try {
        if (!value.startsWith(ciphertextPrefix)) throw new Error();
        const encoded = value.slice(ciphertextPrefix.length);
        const encrypted = Buffer.from(encoded, "base64");
        if (encrypted.toString("base64") !== encoded) throw new Error();
        const decrypted = cipher(key).decrypt(encrypted);
        return new TextDecoder("utf-8", {fatal: true, ignoreBOM: true}).decode(decrypted);
    } catch {
        throw new Error("Encrypted data could not be decrypted");
    }
}
