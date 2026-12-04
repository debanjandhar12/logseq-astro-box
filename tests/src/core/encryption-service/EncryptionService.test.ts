import {afterEach, beforeEach, describe, expect, test, vi} from "vitest";
import {EncryptionService} from "../../../../src/core/encryption-service/EncryptionService";
import {EncryptionKeyStore} from "../../../../src/core/stores/encryption-key-store/EncryptionKeyStore";
import {LogseqAppListeners} from "../../../../src/logseq/LogseqAppListeners";
import {LogseqPluginStorageManager} from "../../../../src/logseq/LogseqPluginStorageManager";
import {InMemoryStore} from "../../../../src/logseq/LogseqPluginStorageManager/InMemoryStore";
import {LogseqSettingAccessor} from "../../../../src/logseq/LogseqSettingAccessor";
import type {PluginSettings} from "../../../../src/settings";

function switchGraph(name: string) {
    LogseqPluginStorageManager.store = new InMemoryStore(name);
    for (const listener of LogseqAppListeners.registeredGraphChangeListeners) listener({name});
}

describe("EncryptionService", () => {
    let settings: PluginSettings;

    beforeEach(() => {
        InMemoryStore.clearAll();
        switchGraph("graph-a");
        settings = {disabled: false};
        vi.spyOn(LogseqSettingAccessor, "getPluginSettings").mockReturnValue(settings);
        vi.spyOn(LogseqSettingAccessor, "updatePluginSettings").mockImplementation(
            async (patch) => {
                Object.assign(settings, patch);
            }
        );
    });

    afterEach(() => vi.restoreAllMocks());

    test("persists independent 32-byte keys once and reuses them on initialization", async () => {
        const save = vi.spyOn(EncryptionKeyStore, "save");
        const update = vi.spyOn(LogseqSettingAccessor, "updatePluginSettings");
        await Promise.all([EncryptionService.init(), EncryptionService.init()]);

        const settingsKey = LogseqSettingAccessor.getPluginSettings().pluginSettingsEncryptionKey;
        const graphKey = await EncryptionKeyStore.read();
        expect(settingsKey).toMatch(/^[0-9a-f]{64}$/);
        expect(graphKey).toMatch(/^[0-9a-f]{64}$/);
        expect(graphKey).not.toBe(settingsKey);

        const settingsCiphertext = EncryptionService.encryptUsingPluginSettingsKey("shared");
        const graphCiphertext = EncryptionService.encryptUsingPluginStorageKey("local");
        await EncryptionService.init();

        expect(EncryptionService.decryptUsingPluginSettingsKey(settingsCiphertext)).toBe("shared");
        expect(EncryptionService.decryptUsingPluginStorageKey(graphCiphertext)).toBe("local");
        expect(update).toHaveBeenCalledTimes(1);
        expect(save).toHaveBeenCalledTimes(1);
    });

    test("preserves Unicode and uses a fresh nonce for every encryption", async () => {
        await EncryptionService.init();
        const value = "\uFEFFこんにちは 🦜";
        const first = EncryptionService.encryptUsingPluginSettingsKey(value);
        const second = EncryptionService.encryptUsingPluginSettingsKey(value);
        expect(first).not.toBe(second);
        expect(EncryptionService.decryptUsingPluginSettingsKey(first)).toBe(value);
        expect(EncryptionService.decryptUsingPluginSettingsKey(second)).toBe(value);
        expect(
            EncryptionService.decryptUsingPluginStorageKey(
                EncryptionService.encryptUsingPluginStorageKey("")
            )
        ).toBe("");
    });

    test("rejects modified ciphertext and ciphertext from the other key scope", async () => {
        await EncryptionService.init();
        const encrypted = EncryptionService.encryptUsingPluginSettingsKey("token");
        const base64 = encrypted.slice(3);
        const bytes = atob(base64);
        const modified = `v1:${btoa(String.fromCharCode(bytes.charCodeAt(0) ^ 1) + bytes.slice(1))}`;
        expect(() => EncryptionService.decryptUsingPluginSettingsKey(modified)).toThrow(
            "Encrypted data could not be decrypted"
        );
        expect(() => EncryptionService.decryptUsingPluginStorageKey(encrypted)).toThrow(
            "Encrypted data could not be decrypted"
        );
    });

    test("invalidates the graph key immediately on graph change without affecting the shared key", async () => {
        await EncryptionService.init();
        const shared = EncryptionService.encryptUsingPluginSettingsKey("shared");
        const graphA = EncryptionService.encryptUsingPluginStorageKey("graph A");

        switchGraph("graph-b");
        expect(() => EncryptionService.decryptUsingPluginStorageKey(graphA)).toThrow(
            "Plugin storage encryption key is unavailable"
        );
        await EncryptionService.init();
        expect(() => EncryptionService.decryptUsingPluginStorageKey(graphA)).toThrow(
            "Encrypted data could not be decrypted"
        );
        expect(EncryptionService.decryptUsingPluginSettingsKey(shared)).toBe("shared");

        switchGraph("graph-a");
        await EncryptionService.init();
        expect(EncryptionService.decryptUsingPluginStorageKey(graphA)).toBe("graph A");
    });

    test("does not activate or save a key from an interrupted graph load", async () => {
        settings.pluginSettingsEncryptionKey = "ab".repeat(32);
        const read = Promise.withResolvers<string | undefined>();
        vi.spyOn(EncryptionKeyStore, "read").mockReturnValueOnce(read.promise);
        const save = vi.spyOn(EncryptionKeyStore, "save");
        const pending = EncryptionService.init();
        switchGraph("graph-b");
        read.resolve(undefined);

        await expect(pending).rejects.toThrow("The active graph changed");
        expect(save).not.toHaveBeenCalled();
        expect(() => EncryptionService.encryptUsingPluginStorageKey("message")).toThrow(
            "Plugin storage encryption key is unavailable"
        );
    });

    test("rejects malformed keys rather than overwriting them", async () => {
        settings.pluginSettingsEncryptionKey = "invalid";
        await expect(EncryptionService.init()).rejects.toThrow(
            "Invalid plugin settings encryption key"
        );
        expect(LogseqSettingAccessor.getPluginSettings().pluginSettingsEncryptionKey).toBe(
            "invalid"
        );

        settings.pluginSettingsEncryptionKey = "ab".repeat(32);
        await EncryptionKeyStore.save("invalid");
        await expect(EncryptionService.init()).rejects.toThrow(
            "Invalid plugin storage encryption key"
        );
        expect(await EncryptionKeyStore.read()).toBe("invalid");
    });
});
