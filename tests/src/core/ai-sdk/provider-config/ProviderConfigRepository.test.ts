import {beforeEach, describe, expect, test, vi} from "vitest";
import {ProviderConfigRepository} from "../../../../../src/core/ai-sdk/provider-config/ProviderConfigRepository";
import {
    decodeProviderConfigs,
    encodeProviderConfigs
} from "../../../../../src/core/ai-sdk/provider-config/providerConfigCodec";
import {
    type ApiKeyProviderConfig,
    type OAuthProviderConfig,
    type ProviderConfig,
    ProviderTypeEnum
} from "../../../../../src/core/ai-sdk/types";
import {EncryptionService} from "../../../../../src/core/encryption-service/EncryptionService";
import type {PluginSettings} from "../../../../../src/settings";

const CODEX_UUID = "10000000-0000-4000-8000-000000000001";
const API_UUID = "10000000-0000-4000-8000-000000000002";

const mocks = vi.hoisted(() => ({
    settings: {} as PluginSettings,
    updatePluginSettings: vi.fn()
}));

vi.mock("../../../../../src/logseq/LogseqSettingAccessor", () => ({
    LogseqSettingAccessor: {
        getPluginSettings: () => mocks.settings,
        updatePluginSettings: mocks.updatePluginSettings
    }
}));

function oauthConfig(overrides: Partial<OAuthProviderConfig> = {}): OAuthProviderConfig {
    return {
        uuid: CODEX_UUID,
        name: "Codex",
        type: ProviderTypeEnum.CODEX_SUBSCRIPTION,
        baseUrl: "https://chatgpt.com/backend-api/codex",
        oauthStorage: {accessToken: "access-1", refreshToken: "refresh-1"},
        models: [{id: "gpt-5", enabled: true}],
        ...overrides
    };
}

function apiConfig(overrides: Partial<ApiKeyProviderConfig> = {}): ApiKeyProviderConfig {
    return {
        uuid: API_UUID,
        name: "OpenAI",
        type: ProviderTypeEnum.OPENAI,
        baseUrl: "https://api.openai.com/v1",
        apiKey: "secret",
        models: [{id: "gpt-5", enabled: true}],
        ...overrides
    };
}

function seedConfigs(configs: ProviderConfig[]) {
    mocks.settings.providerConfigSetting = EncryptionService.encryptUsingPluginSettingsKey(
        encodeProviderConfigs(configs)
    );
}

describe("ProviderConfigRepository", () => {
    beforeEach(() => {
        mocks.settings = {disabled: false, pluginSettingsEncryptionKey: "ab".repeat(32)};
        mocks.updatePluginSettings.mockReset();
        mocks.updatePluginSettings.mockImplementation(async (patch) => {
            Object.assign(mocks.settings, patch);
        });
    });

    test("reads encrypted provider configurations from settings", () => {
        const configs = [oauthConfig(), apiConfig()];
        seedConfigs(configs);

        expect(ProviderConfigRepository.read()).toEqual(configs);
        mocks.settings.providerConfigSetting = undefined;
        expect(ProviderConfigRepository.read()).toEqual([]);
    });

    test("initializes the encrypted default only when no provider configurations are stored", async () => {
        await ProviderConfigRepository.initializeDefaults();
        const initial = mocks.settings.providerConfigSetting;
        expect(ProviderConfigRepository.read()).toMatchObject([{name: "OpenCode Zen"}]);
        expect(() => decodeProviderConfigs(initial)).toThrow();

        await ProviderConfigRepository.initializeDefaults();
        expect(mocks.settings.providerConfigSetting).toBe(initial);
        expect(mocks.updatePluginSettings).toHaveBeenCalledTimes(1);
    });

    test("does not read or overwrite Base64-only settings without an explicit reset", async () => {
        const legacyValue = encodeProviderConfigs([apiConfig()]);
        mocks.settings.providerConfigSetting = legacyValue;

        await ProviderConfigRepository.initializeDefaults();
        expect(() => ProviderConfigRepository.read()).toThrow(
            "Stored provider configurations are invalid"
        );
        await expect(ProviderConfigRepository.save([{config: apiConfig()}])).rejects.toThrow(
            "Stored provider configurations are invalid"
        );
        expect(mocks.settings.providerConfigSetting).toBe(legacyValue);

        await ProviderConfigRepository.reset();
        expect(ProviderConfigRepository.read()).toMatchObject([{name: "OpenCode Zen"}]);
        expect(() => decodeProviderConfigs(mocks.settings.providerConfigSetting)).toThrow();
    });

    test("updates only the target OAuth storage and encrypts the result", async () => {
        const codex = oauthConfig();
        const api = apiConfig();
        seedConfigs([codex, api]);

        await ProviderConfigRepository.updateOAuthStorage(codex.uuid, (storage) => ({
            ...storage,
            accessToken: "access-2"
        }));

        expect(() => decodeProviderConfigs(mocks.settings.providerConfigSetting)).toThrow();
        expect(ProviderConfigRepository.read()).toEqual([
            {...codex, oauthStorage: {...codex.oauthStorage, accessToken: "access-2"}},
            api
        ]);
    });

    test("rejects OAuth updates for missing and API-key providers", async () => {
        seedConfigs([apiConfig()]);

        await expect(
            ProviderConfigRepository.updateOAuthStorage(API_UUID, (storage) => storage)
        ).rejects.toThrow("OAuth provider configuration is unavailable");
        await expect(
            ProviderConfigRepository.updateOAuthStorage(CODEX_UUID, (storage) => storage)
        ).rejects.toThrow("OAuth provider configuration is unavailable");
    });

    test("preserves storage changed while an unmodified modal draft was open", async () => {
        const draft = oauthConfig();
        const refreshed = oauthConfig({oauthStorage: {accessToken: "access-2"}});
        seedConfigs([refreshed]);

        await ProviderConfigRepository.save([
            {config: {...draft, models: [{id: "gpt-5.1", enabled: true}]}}
        ]);

        expect(ProviderConfigRepository.read()).toEqual([
            {...refreshed, models: [{id: "gpt-5.1", enabled: true}]}
        ]);
    });

    test("applies an explicit storage replacement", async () => {
        const codex = oauthConfig();
        seedConfigs([codex]);

        await ProviderConfigRepository.save([
            {
                config: codex,
                oauthStorageMutation: {kind: "replace", oauthStorage: {accessToken: "new"}}
            }
        ]);
        expect(ProviderConfigRepository.read()[0]).toMatchObject({
            oauthStorage: {accessToken: "new"}
        });
    });

    test("compare-and-set does not overwrite a concurrent OAuth refresh", async () => {
        const baseline = {accessToken: "access-1", refreshToken: "refresh-1"};
        const refreshed = oauthConfig({oauthStorage: {accessToken: "runtime-refresh"}});
        seedConfigs([refreshed]);

        await ProviderConfigRepository.save([
            {
                config: oauthConfig(),
                oauthStorageMutation: {
                    kind: "compare-and-set",
                    baseline,
                    oauthStorage: {accessToken: "modal-login"}
                }
            }
        ]);

        expect(ProviderConfigRepository.read()[0]).toMatchObject({
            oauthStorage: {accessToken: "runtime-refresh"}
        });
    });

    test("reconciles selection using provider UUID and model ID", async () => {
        mocks.settings.selectedModelId = `${CODEX_UUID}////missing`;

        await ProviderConfigRepository.save([{config: apiConfig()}]);

        expect(mocks.settings.selectedModelId).toBe(`${API_UUID}////gpt-5`);
        expect(ProviderConfigRepository.read()).toEqual([apiConfig()]);
        expect(() => decodeProviderConfigs(mocks.settings.providerConfigSetting)).toThrow();
    });

    test("waits for a settings write before rereading for a concurrent OAuth update", async () => {
        seedConfigs([oauthConfig()]);
        const firstWrite = Promise.withResolvers<void>();
        mocks.updatePluginSettings.mockImplementationOnce(async (patch) => {
            await firstWrite.promise;
            Object.assign(mocks.settings, patch);
        });

        const first = ProviderConfigRepository.updateOAuthStorage(CODEX_UUID, (storage) => ({
            ...storage,
            accessToken: "access-2"
        }));
        const second = ProviderConfigRepository.updateOAuthStorage(CODEX_UUID, (storage) => ({
            ...storage,
            refreshToken: "refresh-2"
        }));
        expect(mocks.updatePluginSettings).toHaveBeenCalledTimes(1);
        firstWrite.resolve();
        await Promise.all([first, second]);

        expect(ProviderConfigRepository.read()[0]).toMatchObject({
            oauthStorage: {accessToken: "access-2", refreshToken: "refresh-2"}
        });
    });
});
