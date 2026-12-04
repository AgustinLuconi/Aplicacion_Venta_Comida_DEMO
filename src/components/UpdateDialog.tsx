import { useLanguage } from '../contexts/LanguageContext';
import type { UpdateInfo, DownloadState } from '../hooks/useAppUpdate';

interface Props {
    updateInfo: UpdateInfo;
    progress: number;
    downloadState: DownloadState;
    downloadError: string | null;
    onDownload: () => void;
    onRequestPermission: () => void;
    onDismiss: () => void;
    onRetry: () => void;
}

export default function UpdateDialog({
    updateInfo,
    progress,
    downloadState,
    downloadError,
    onDownload,
    onRequestPermission,
    onDismiss,
    onRetry,
}: Props) {
    const { t } = useLanguage();

    const isDownloading = downloadState === 'downloading';
    const needsPermission = downloadState === 'permission-needed';
    const isInstalling = downloadState === 'installing';
    const hasError = downloadState === 'error';
    const canDismiss = !updateInfo.forceUpdate || isInstalling || hasError;
    const isBusy = isDownloading;

    return (
        <div className="fixed inset-0 z-[80] flex items-end">
            {/* Backdrop */}
            <div
                className="absolute inset-0 bg-black/50 backdrop-blur-sm animate-fade-in"
                onClick={canDismiss && !isBusy ? onDismiss : undefined}
            />

            {/* Bottom sheet */}
            <div className="relative w-full md:max-w-xl md:mx-auto bg-surface-light dark:bg-surface-dark rounded-t-3xl shadow-2xl animate-slide-up">
                {/* Drag handle */}
                <div className="w-10 h-1 bg-border-light dark:bg-border-dark rounded-full mx-auto mt-3" />

                <div className="px-6 pt-5 pb-10 space-y-4">
                    {/* Header */}
                    <div className="text-center space-y-1">
                        <p className="text-xs font-semibold uppercase tracking-wider text-primary">
                            {t('update.available')}
                        </p>
                        <h2 className="text-xl font-bold text-text-main-light dark:text-text-main-dark">
                            {t('update.title')} {updateInfo.versionName}
                        </h2>
                        {updateInfo.forceUpdate && !isInstalling && (
                            <p className="text-xs text-amber-500 font-medium">
                                {t('update.forced')}
                            </p>
                        )}
                    </div>

                    {/* Release notes */}
                    {updateInfo.releaseNotes && !isInstalling && !hasError && (
                        <div className="bg-background-light dark:bg-background-dark rounded-2xl p-4">
                            <p className="text-xs font-semibold text-text-sub-light dark:text-text-sub-dark uppercase tracking-wide mb-2">
                                {t('update.whatsNew')}
                            </p>
                            <p className="text-sm text-text-main-light dark:text-text-main-dark leading-relaxed">
                                {updateInfo.releaseNotes}
                            </p>
                        </div>
                    )}

                    {/* Permission needed */}
                    {needsPermission && (
                        <div className="bg-amber-50 dark:bg-amber-900/20 rounded-2xl p-4">
                            <p className="text-sm text-amber-700 dark:text-amber-300 leading-relaxed">
                                {t('update.permissionNeeded')}
                            </p>
                        </div>
                    )}

                    {/* Installing state */}
                    {isInstalling && (
                        <div className="bg-green-50 dark:bg-green-900/20 rounded-2xl p-4 text-center space-y-1">
                            <p className="text-sm font-semibold text-green-700 dark:text-green-300">
                                {t('update.installerOpen')}
                            </p>
                            <p className="text-xs text-green-600 dark:text-green-400">
                                {t('update.installerHint')}
                            </p>
                        </div>
                    )}

                    {/* Error state */}
                    {hasError && (
                        <div className="bg-red-50 dark:bg-red-900/20 rounded-2xl p-4 space-y-1">
                            <p className="text-sm font-semibold text-red-700 dark:text-red-300">
                                {t('update.errorTitle')}
                            </p>
                            {downloadError && (
                                <p className="text-xs text-red-600 dark:text-red-400 font-mono break-all">
                                    {downloadError}
                                </p>
                            )}
                        </div>
                    )}

                    {/* Progress bar */}
                    {isDownloading && (
                        <div className="space-y-2">
                            <div className="w-full bg-border-light dark:bg-border-dark rounded-full h-2 overflow-hidden">
                                <div className="h-2 bg-primary rounded-full animate-pulse w-full" />
                            </div>
                            <p className="text-xs text-center text-text-sub-light dark:text-text-sub-dark">
                                {progress === 100 ? t('update.installing') : t('update.downloading')}
                            </p>
                        </div>
                    )}

                    {/* Actions */}
                    <div className="flex flex-col gap-3 pt-1">
                        {needsPermission ? (
                            <button
                                onClick={onRequestPermission}
                                className="w-full py-4 rounded-2xl font-bold text-base text-white bg-amber-500 active:bg-amber-600 transition-transform active:scale-95"
                            >
                                {t('update.enablePermission')}
                            </button>
                        ) : isInstalling ? (
                            <button
                                onClick={onDismiss}
                                className="w-full py-4 rounded-2xl font-bold text-base
                                    text-text-main-light dark:text-text-main-dark
                                    bg-background-light dark:bg-background-dark
                                    border border-border-light dark:border-border-dark
                                    transition-transform active:scale-95"
                            >
                                {t('update.close')}
                            </button>
                        ) : hasError ? (
                            <button
                                onClick={onRetry}
                                className="w-full py-4 rounded-2xl font-bold text-base text-white bg-primary active:bg-primary/90 transition-transform active:scale-95"
                            >
                                {t('update.retry')}
                            </button>
                        ) : (
                            <button
                                onClick={onDownload}
                                disabled={isDownloading}
                                className="w-full py-4 rounded-2xl font-bold text-base text-white bg-primary active:bg-primary/90 transition-transform active:scale-95 disabled:opacity-60 disabled:active:scale-100"
                            >
                                {isDownloading ? t('update.downloading') : t('update.download')}
                            </button>
                        )}

                        {canDismiss && !isBusy && !isInstalling && (
                            <button
                                onClick={onDismiss}
                                className="w-full py-4 rounded-2xl font-bold text-base
                                    text-text-main-light dark:text-text-main-dark
                                    bg-background-light dark:bg-background-dark
                                    border border-border-light dark:border-border-dark
                                    transition-transform active:scale-95"
                            >
                                {t('update.later')}
                            </button>
                        )}
                    </div>
                </div>
            </div>
        </div>
    );
}
