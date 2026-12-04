import AsyncLock from "async-lock";
import {v4 as uuidv4} from "uuid";
import {LogseqSettingAccessor} from "../../../logseq/LogseqSettingAccessor";
import {EncryptionService} from "../../encryption-service/EncryptionService";
import {
    isOAuthProviderConfig,
    type OAuthProviderConfig,
    type ProviderConfig,
    ProviderTypeEnum
} from "../types";
import {DEFAULT_OPENAI_COMPATIBLE_BASE_URL} from "./constants";
import {decodeProviderConfigs, encodeProviderConfigs} from "./providerConfigCodec";
import {reconcileSelectedModelId} from "./selectedModelId";

export type OAuthStorageMutation =
    | {kind: "replace"; oauthStorage: Record<string, string>}
    | {
          kind: "compare-and-set";
          baseline: Record<string, string>;
          oauthStorage: Record<string, string>;
      };

export interface ProviderConfigSaveDraft {
    config: ProviderConfig;
    oauthStorageMutation?: OAuthStorageMutation;
}

function storageMatches(left: Record<string, string>, right: Record<string, string>): boolean {
    return JSON.stringify(left) === JSON.stringify(right);
}

class ProviderConfigRepositoryImpl {
    private readonly lock = new AsyncLock();

    read(): ProviderConfig[] {
        return this.readConfigs(LogseqSettingAccessor.getPluginSettings().providerConfigSetting);
    }

    async initializeDefaults(): Promise<void> {
        await this.lock.acquire("provider-configs", async () => {
            const settings = LogseqSettingAccessor.getPluginSettings();
            if (settings.providerConfigSetting == null) {
                await this.writeDefaults(settings.selectedModelId);
            }
        });
    }

    async reset(): Promise<void> {
        await this.lock.acquire("provider-configs", async () => {
            await this.writeDefaults(LogseqSettingAccessor.getPluginSettings().selectedModelId);
        });
    }

    async updateOAuthStorage(
        providerUuid: string,
        update: (storage: Record<string, string>) => Record<string, string>
    ): Promise<void> {
        await this.lock.acquire("provider-configs", async () => {
            const settings = LogseqSettingAccessor.getPluginSettings();
            const configs = this.readConfigs(settings.providerConfigSetting);
            const config = configs.find((candidate) => candidate.uuid === providerUuid);
            if (!config || !isOAuthProviderConfig(config)) {
                throw new Error("OAuth provider configuration is unavailable");
            }
            config.oauthStorage = update({...config.oauthStorage});
            await LogseqSettingAccessor.updatePluginSettings({
                providerConfigSetting: this.encryptConfigs(configs)
            });
        });
    }

    async save(drafts: ProviderConfigSaveDraft[]): Promise<void> {
        await this.lock.acquire("provider-configs", async () => {
            const settings = LogseqSettingAccessor.getPluginSettings();
            const currentConfigs = this.readConfigs(settings.providerConfigSetting);
            const currentByUuid = new Map(currentConfigs.map((config) => [config.uuid, config]));
            const configs = drafts.map(({config, oauthStorageMutation}) => {
                if (!isOAuthProviderConfig(config)) return config;

                const current = currentByUuid.get(config.uuid);
                const currentIsOAuth = current !== undefined && isOAuthProviderConfig(current);
                const currentStorage = currentIsOAuth ? current.oauthStorage : {};
                return {
                    ...config,
                    oauthStorage: this.resolveOAuthStorage(
                        currentStorage,
                        config.oauthStorage,
                        oauthStorageMutation,
                        currentIsOAuth
                    )
                } satisfies OAuthProviderConfig;
            });
            await this.writeConfigs(configs, settings.selectedModelId);
        });
    }

    private readConfigs(encrypted: string | null | undefined): ProviderConfig[] {
        if (encrypted == null) return [];
        try {
            return decodeProviderConfigs(
                EncryptionService.decryptUsingPluginSettingsKey(encrypted)
            );
        } catch {
            throw new Error("Stored provider configurations are invalid");
        }
    }

    private encryptConfigs(configs: ProviderConfig[]): string {
        return EncryptionService.encryptUsingPluginSettingsKey(encodeProviderConfigs(configs));
    }

    private async writeConfigs(
        configs: ProviderConfig[],
        selectedModelId: string | undefined
    ): Promise<void> {
        await LogseqSettingAccessor.updatePluginSettings({
            providerConfigSetting: this.encryptConfigs(configs),
            selectedModelId: reconcileSelectedModelId(selectedModelId, configs)
        });
    }

    private async writeDefaults(selectedModelId: string | undefined): Promise<void> {
        await this.writeConfigs(
            [
                {
                    uuid: uuidv4(),
                    name: "OpenCode Zen",
                    type: ProviderTypeEnum.OPENAI_COMPATIBLE,
                    baseUrl: DEFAULT_OPENAI_COMPATIBLE_BASE_URL,
                    apiKey: "test",
                    models: [{id: "big-pickle", enabled: true}]
                }
            ],
            selectedModelId
        );
    }

    private resolveOAuthStorage(
        current: Record<string, string>,
        draft: Record<string, string>,
        mutation: OAuthStorageMutation | undefined,
        hasCurrentConfig: boolean
    ): Record<string, string> {
        if (!mutation) return hasCurrentConfig ? current : draft;
        if (mutation.kind === "replace") return mutation.oauthStorage;
        return storageMatches(current, mutation.baseline) ? mutation.oauthStorage : current;
    }
}

export const ProviderConfigRepository = new ProviderConfigRepositoryImpl();
