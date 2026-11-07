import {logger} from "../../logger";
import {LOGSEQ_THEME_VARIABLES} from "./constants";

/**
 * ThemeManager - Centralized theme variable management
 *
 * Provides utilities to fetch Logseq theme variables and apply them to different contexts:
 * - Iframe body (for main UI)
 * - Shadow DOM root (for sidebar)
 */
export class ThemeManager {
    /**
     * Fetch theme variables from Logseq
     * @returns Promise resolving to theme variable values or null if unavailable
     */
    private static async fetchThemeVariables(): Promise<Record<string, string> | null> {
        try {
            // @ts-ignore - logseq.UI.resolveThemeCssPropsVals is not in types
            const vals = await logseq.UI.resolveThemeCssPropsVals(LOGSEQ_THEME_VARIABLES);
            if (!vals) {
                logger.warn("Theme variables not available; retaining existing styles");
                return null;
            }
            return vals as Record<string, string>;
        } catch (error) {
            logger.warn("Failed to fetch theme variables; retaining existing styles", error);
            return null;
        }
    }

    /**
     * Apply theme variables to the iframe body element
     * Used by UI.ts for the main UI (iframe context)
     */
    public static async applyThemeToBody(body): Promise<void> {
        const vals = await ThemeManager.fetchThemeVariables();
        if (!vals) {
            return;
        }

        const style = body.style;
        Object.entries(vals).forEach(([k, v]) => {
            style.setProperty(k, v);
        });
    }
}
