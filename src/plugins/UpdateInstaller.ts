import { registerPlugin } from '@capacitor/core';

export interface UpdateInstallerPlugin {
    downloadApk(options: { url: string }): Promise<void>;
    install(): Promise<void>;
    checkInstallPermission(): Promise<{ granted: boolean }>;
    requestInstallPermission(): Promise<void>;
}

export const UpdateInstaller = registerPlugin<UpdateInstallerPlugin>('UpdateInstaller');
