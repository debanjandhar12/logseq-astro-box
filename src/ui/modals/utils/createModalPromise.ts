import type React from "react";
import {logger} from "../../../logger";
import {UI} from "../../UI";

export interface ModalPromiseOptions {
    mountPath?: string;
    errorMessage?: string;
}

interface ModalPromiseContext {
    modalId: string | null;
}

/**
 * A standardized modal promise wrapper that handles mounting/unmounting
 */
export async function createModalPromise<T>(
    ComponentFactory: (props: {
        resolve: (value: T) => void;
        reject: (error: any) => void;
        modalContext?: ModalPromiseContext;
        [key: string]: any;
    }) => React.ReactElement,
    componentProps: Record<string, any> = {},
    options: ModalPromiseOptions = {}
): Promise<T> {
    const {errorMessage = "Failed to open modal"} = options;

    return new Promise<T>((resolve, reject) => {
        const mountModal = async () => {
            try {
                const modalId = `modal-${++UI.modalIdCounter}`;

                const modalContext: ModalPromiseContext = {modalId};

                await UI.showModal(
                    ComponentFactory({
                        resolve,
                        reject,
                        modalContext,
                        ...componentProps
                    }),
                    modalId
                );
            } catch (error) {
                logger.error(errorMessage, error);
                try {
                    await logseq.UI.showMsg(errorMessage, "error");
                } catch (notificationError) {
                    logger.warn("Failed to show modal error notification", notificationError);
                }
                reject(error);
            }
        };
        void mountModal();
    });
}
