import {LogseqPluginStorageManager} from "../../../logseq/LogseqPluginStorageManager";

export class EncryptionKeyStore {
    static readonly groupName = "encryption-key";
    private static readonly fileName = "key.txt";

    static read(): Promise<string | undefined> {
        return LogseqPluginStorageManager.getFileContent(
            EncryptionKeyStore.groupName,
            EncryptionKeyStore.fileName
        );
    }

    static async save(key: string): Promise<void> {
        await LogseqPluginStorageManager.saveFile(
            EncryptionKeyStore.groupName,
            EncryptionKeyStore.fileName,
            key
        );
    }
}
