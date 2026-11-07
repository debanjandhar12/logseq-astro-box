import {logger} from "../../../logger";
import type {ProviderConfig} from "../types";
import {ProviderConfigRepository} from "./ProviderConfigRepository";

export function readProviderConfigs(): ProviderConfig[] {
    try {
        return ProviderConfigRepository.read();
    } catch {
        logger.warn("Failed to read provider configurations; using an empty list");
        return [];
    }
}
