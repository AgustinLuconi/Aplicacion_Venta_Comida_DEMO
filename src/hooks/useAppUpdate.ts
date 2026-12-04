import { useState, useEffect, useCallback } from 'react';
import { Capacitor } from '@capacitor/core';
import { App } from '@capacitor/app';
import { doc, getDoc } from 'firebase/firestore';
import { ref, getDownloadURL } from 'firebase/storage';
import { db, storage } from '../firebase';
import { UpdateInstaller } from '../plugins/UpdateInstaller';

export interface UpdateInfo {
    versionCode: number;
    versionName: string;
    downloadPath: string;
    forceUpdate: boolean;
    releaseNotes: string;
}

export type DownloadState = 'idle' | 'downloading' | 'permission-needed' | 'installing' | 'error';

export function useAppUpdate(isAuthenticated: boolean) {
    const [updateInfo, setUpdateInfo] = useState<UpdateInfo | null>(null);
    const [progress, setProgress] = useState(0);
    const [downloadState, setDownloadState] = useState<DownloadState>('idle');
    const [downloadError, setDownloadError] = useState<string | null>(null);

    // Check for update once after authentication
    useEffect(() => {
        if (!isAuthenticated) return;
        if (Capacitor.getPlatform() !== 'android') return;

        let cancelled = false;

        async function checkUpdate() {
            try {
                const { build } = await App.getInfo();
                const localBuild = parseInt(build, 10);

                const snap = await getDoc(doc(db, 'appConfig', 'version'));
                if (!snap.exists() || cancelled) return;

                const data = snap.data() as UpdateInfo;
                if (data.versionCode > localBuild) {
                    setUpdateInfo(data);
                }
            } catch {
                // Silently ignore — update check is non-critical
            }
        }

        checkUpdate();
        return () => { cancelled = true; };
    }, [isAuthenticated]);

    const handleDownload = useCallback(async () => {
        if (!updateInfo) return;

        setDownloadError(null);

        try {
            setDownloadState('downloading');
            setProgress(0);

            // Get public download URL (simple API call, not the file itself)
            const url = await getDownloadURL(ref(storage, updateInfo.downloadPath));

            // Download via native Android HttpURLConnection — bypasses WebView CORS restrictions
            await UpdateInstaller.downloadApk({ url });
            setProgress(100);

            // Check install permission before launching
            const { granted } = await UpdateInstaller.checkInstallPermission();
            if (!granted) {
                setDownloadState('permission-needed');
                return;
            }

            // Fires install intent and returns immediately — installer opens in a new Android task
            await UpdateInstaller.install();
            setDownloadState('installing');
        } catch (err) {
            console.error('Update failed:', err);
            setDownloadError(err instanceof Error ? err.message : String(err));
            setDownloadState('error');
        }
    }, [updateInfo]);

    const handleRequestPermission = useCallback(async () => {
        await UpdateInstaller.requestInstallPermission();
        // After returning from Settings, try installing (user may have granted permission)
        setDownloadState('idle');
    }, []);

    const dismiss = useCallback(() => {
        setUpdateInfo(null);
        setDownloadState('idle');
        setDownloadError(null);
    }, []);

    const retryDownload = useCallback(() => {
        setDownloadState('idle');
        setDownloadError(null);
    }, []);

    return { updateInfo, progress, downloadState, downloadError, handleDownload, handleRequestPermission, dismiss, retryDownload };
}

