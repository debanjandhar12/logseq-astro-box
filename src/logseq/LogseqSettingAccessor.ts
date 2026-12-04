import type {SettingSchemaDesc} from "@logseq/libs/dist/LSPlugin";
import pTimeout from "p-timeout";
import type {PluginSettings} from "../settings";

export class LogseqSettingAccessor {
    static init() {
        logseq.onSettingsChanged((newSettings, oldSettings) => {
            for (const listener of LogseqSettingAccessor.registeredSettingsChangeListeners) {
                listener(newSettings, oldSettings);
            }
        });
    }

    static useSettingsSchema(schemas: Array<SettingSchemaDesc>): void {
        logseq.useSettingsSchema(schemas);
    }

    static registeredSettingsChangeListeners: Array<
        (newSettings: PluginSettings, oldSettings: PluginSettings) => void
    > = [];
    static registerSettingsChangeListener(
        listener: (newSettings: PluginSettings, oldSettings: PluginSettings) => void
    ): () => void {
        LogseqSettingAccessor.registeredSettingsChangeListeners.push(listener);
        return () => {
            const idx = LogseqSettingAccessor.registeredSettingsChangeListeners.indexOf(listener);
            if (idx >= 0) LogseqSettingAccessor.registeredSettingsChangeListeners.splice(idx, 1);
        };
    }

    static getPluginSettings(): PluginSettings {
        return logseq.settings as PluginSettings;
    }

    // The SDK sends updates without waiting for its local settings snapshot to reflect them.
    static async updatePluginSettings(partialSettings: Partial<PluginSettings>): Promise<void> {
        const entries = Object.entries(partialSettings);
        if (entries.length === 0) return;

        let unsubscribe: () => void;
        const reflected = new Promise<void>((resolve) => {
            unsubscribe = logseq.onSettingsChanged((settings) => {
                if (entries.every(([key, value]) => settings[key] === value)) resolve();
            });
        });
        try {
            await logseq.updateSettings(partialSettings);
            await pTimeout(reflected, {
                milliseconds: 5000,
                message: "Logseq did not confirm the plugin settings update"
            });
        } finally {
            unsubscribe?.();
        }
    }
}
