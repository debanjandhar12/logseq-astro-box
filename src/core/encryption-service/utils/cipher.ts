import {xchacha20poly1305} from "@noble/ciphers/chacha.js";
import {managedNonce} from "@noble/ciphers/utils.js";

export const cipher = managedNonce(xchacha20poly1305);
export const ciphertextPrefix = "v1:";
