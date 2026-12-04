import {bytesToHex, hexToBytes, randomBytes} from "@noble/ciphers/utils.js";
import {LogseqAppListeners} from "../../logseq/LogseqAppListeners";
import {LogseqSettingAccessor} from "../../logseq/LogseqSettingAccessor";
import {EncryptionKeyStore} from "../stores/encryption-key-store/EncryptionKeyStore";
import {decryptString} from "./utils/decryptString";
import {encryptString} from "./utils/encryptString";

const keyLength = 32;

export class EncryptionService {
    private static storageKey?: Uint8Array;
    private static initialization?: Promise<void>;
    private static graphRevision = 0;
    private static listeningForGraphChanges = false;

    static init(): Promise<void> {
        if (!EncryptionService.listeningForGraphChanges) {
            LogseqAppListeners.registerGraphChangeListener(() => {
                EncryptionService.graphRevision++;
                EncryptionService.storageKey = undefined;
            });
            EncryptionService.listeningForGraphChanges = true;
        }

        EncryptionService.initialization ??= EncryptionService.initializeKeys().finally(() => {
            EncryptionService.initialization = undefined;
        });
        return EncryptionService.initialization;
    }

    static encryptUsingPluginSettingsKey(value: string): string {
        return encryptString(value, EncryptionService.getSettingsKey());
    }

    static decryptUsingPluginSettingsKey(value: string): string {
        return decryptString(value, EncryptionService.getSettingsKey());
    }

    static encryptUsingPluginStorageKey(value: string): string {
        return encryptString(value, EncryptionService.getStorageKey());
    }

    static decryptUsingPluginStorageKey(value: string): string {
        return decryptString(value, EncryptionService.getStorageKey());
    }

    private static async initializeKeys(): Promise<void> {
        EncryptionService.storageKey = undefined;
        const graphRevision = EncryptionService.graphRevision;
        const settingsKey = LogseqSettingAccessor.getPluginSettings().pluginSettingsEncryptionKey;
        if (settingsKey == null) {
            await LogseqSettingAccessor.updatePluginSettings({
                pluginSettingsEncryptionKey: bytesToHex(randomBytes(keyLength))
            });
        } else {
            EncryptionService.decodeKey(settingsKey, "plugin settings");
        }

        EncryptionService.assertSameGraph(graphRevision);
        let storedKey = await EncryptionKeyStore.read();
        EncryptionService.assertSameGraph(graphRevision);
        if (storedKey === undefined) {
            storedKey = bytesToHex(randomBytes(keyLength));
            await EncryptionKeyStore.save(storedKey);
            EncryptionService.assertSameGraph(graphRevision);
        }
        EncryptionService.storageKey = EncryptionService.decodeKey(storedKey, "plugin storage");
    }

    private static decodeKey(
        value: unknown,
        scope: "plugin settings" | "plugin storage"
    ): Uint8Array {
        if (typeof value !== "string" || !/^[0-9a-f]{64}$/.test(value)) {
            throw new Error(`Invalid ${scope} encryption key`);
        }
        return hexToBytes(value);
    }

    private static assertSameGraph(revision: number): void {
        if (revision !== EncryptionService.graphRevision) {
            throw new Error("The active graph changed during encryption initialization");
        }
    }

    private static getSettingsKey(): Uint8Array {
        const key = LogseqSettingAccessor.getPluginSettings().pluginSettingsEncryptionKey;
        if (key == null) throw new Error("Plugin settings encryption key is unavailable");
        return EncryptionService.decodeKey(key, "plugin settings");
    }

    private static getStorageKey(): Uint8Array {
        if (EncryptionService.storageKey === undefined) {
            throw new Error("Plugin storage encryption key is unavailable");
        }
        return EncryptionService.storageKey;
    }
}
