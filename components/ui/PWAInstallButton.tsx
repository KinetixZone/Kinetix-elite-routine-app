import React, { useEffect, useState } from 'react';
import { registerBackHandler } from '../../lib/backInterceptor';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

export function usePWAInstall() {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [isInstalled, setIsInstalled] = useState(false);
  const [isIOS, setIsIOS] = useState(false);
  const [isInAppBrowser, setIsInAppBrowser] = useState(false);
  const [isIOSSafari, setIsIOSSafari] = useState(false);

  useEffect(() => {
    const isStandalone =
      window.matchMedia('(display-mode: standalone)').matches ||
      (window.navigator as unknown as { standalone?: boolean }).standalone === true;
    setIsInstalled(isStandalone);

    const ua = window.navigator.userAgent.toLowerCase();
    const ios = /iphone|ipad|ipod/.test(ua) || (window.navigator.platform === 'MacIntel' && window.navigator.maxTouchPoints > 1);
    const inApp = /whatsapp|instagram|fbav|fban|messenger|line\/|tiktok|snapchat|twitter|gsa\//.test(ua);
    const isAltIOSBrowser = /crios|fxios|edgios|opios/.test(ua);
    setIsIOS(ios);
    setIsInAppBrowser(inApp);
    setIsIOSSafari(ios && !inApp && !isAltIOSBrowser && /safari/.test(ua));

    const onPrompt = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };
    const onInstalled = () => {
      setIsInstalled(true);
      setDeferredPrompt(null);
    };

    window.addEventListener('beforeinstallprompt', onPrompt);
    window.addEventListener('appinstalled', onInstalled);
    return () => {
      window.removeEventListener('beforeinstallprompt', onPrompt);
      window.removeEventListener('appinstalled', onInstalled);
    };
  }, []);

  const install = async () => {
    if (!deferredPrompt) return false;
    await deferredPrompt.prompt();
    const { outcome } = await deferredPrompt.userChoice;
    if (outcome === 'accepted') {
      setIsInstalled(true);
      setDeferredPrompt(null);
      return true;
    }
    return false;
  };

  return { isInstallable: !!deferredPrompt, isInstalled, isIOS, isInAppBrowser, isIOSSafari, install };
}

export const PWAInstallButton: React.FC<{ compact?: boolean }> = ({ compact = false }) => {
  const { isInstallable, isInstalled, isIOS, isInAppBrowser, isIOSSafari, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);
  const [copiedUrl, setCopiedUrl] = useState(false);

  useEffect(() => {
    if (!showGuide) return;
    const unreg = registerBackHandler(() => {
      setShowGuide(false);
      return true;
    });
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        setShowGuide(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => {
      unreg();
      window.removeEventListener('keydown', onKey);
    };
  }, [showGuide]);

  const handleCopyLink = async () => {
    try {
      const url = window.location.origin + '/';
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(url);
      } else {
        const input = document.createElement('input');
        input.value = url;
        document.body.appendChild(input);
        input.select();
        document.execCommand('copy');
        document.body.removeChild(input);
      }
      setCopiedUrl(true);
      setTimeout(() => setCopiedUrl(false), 2500);
    } catch {
      setCopiedUrl(false);
    }
  };

  if (isInstalled) return null;

  return (
    <>
      <button
        type="button"
        onClick={() => (isInstallable ? install() : setShowGuide(true))}
        className={
          compact
            ? 'px-3 py-1.5 rounded-xl bg-cyan-500/15 hover:bg-cyan-500 text-cyan-300 hover:text-black border border-cyan-500/30 text-[10px] font-black uppercase tracking-wider transition-all whitespace-nowrap'
            : 'w-full py-3.5 px-4 rounded-2xl bg-cyan-500/15 hover:bg-cyan-500 text-cyan-300 hover:text-black border border-cyan-500/30 text-xs font-black uppercase tracking-wider transition-all flex items-center justify-center gap-2'
        }
      >
        <span>📲</span>
        <span>{compact ? 'Instalar App' : 'Agregar Kinetix a Pantalla de Inicio'}</span>
      </button>

      {showGuide && (
        <div onClick={() => setShowGuide(false)} className="fixed inset-0 z-[2500] bg-black/85 backdrop-blur-md flex items-center justify-center p-4">
          <div onClick={e => e.stopPropagation()} className="bg-[#0F0F11] border border-cyan-500/30 rounded-3xl p-6 max-w-sm w-full space-y-4 shadow-2xl">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-black uppercase italic text-white">
                {isIOS ? 'Instalar en iPhone / iPad' : 'Instalar en tu Celular'}
              </h3>
              <button type="button" onClick={() => setShowGuide(false)} className="text-white/50 hover:text-white text-sm px-2">✕</button>
            </div>

            {isInAppBrowser && (
              <div className="bg-amber-950/60 border border-amber-500/40 rounded-2xl p-3 text-[11px] text-amber-100 leading-relaxed space-y-2">
                <p>
                  <strong>Estás dentro de otra app</strong> (WhatsApp, Instagram o Facebook). Ahí no aparece la opción de instalar.
                </p>
                <button
                  type="button"
                  onClick={handleCopyLink}
                  className="w-full py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-black text-[10px] font-black uppercase tracking-wider transition-all"
                >
                  {copiedUrl ? '✓ Enlace copiado — Pégalo en Safari' : '📋 Copiar enlace para abrir en Safari'}
                </button>
              </div>
            )}

            {isIOS ? (
              <div className="space-y-3">
                <p className="text-[11px] text-white/60 leading-relaxed">
                  En iPhone Apple no usa botón de descarga directa como Android; se instala desde el botón <strong>Compartir</strong>:
                </p>
                <ol className="text-xs text-white/85 space-y-2 list-decimal pl-4 leading-relaxed">
                  {!isIOSSafari && (
                    <li>Abre este enlace en <strong>Safari</strong> (el navegador de la brújula azul).</li>
                  )}
                  <li>
                    Toca el ícono de <strong>Compartir</strong> (cuadro con flecha hacia arriba <strong>↑</strong>) {isIOSSafari ? 'abajo en la barra' : 'arriba o abajo'}.
                  </li>
                  <li>Baja un poco y elige <strong>"Agregar a pantalla de inicio"</strong> (o <em>Add to Home Screen</em>).</li>
                  <li>Toca <strong>"Agregar"</strong> arriba a la derecha.</li>
                </ol>
                {!isInAppBrowser && (
                  <button
                    type="button"
                    onClick={handleCopyLink}
                    className="w-full py-2.5 rounded-xl bg-white/10 hover:bg-white/20 text-cyan-300 text-[10px] font-black uppercase tracking-wider transition-all border border-white/10"
                  >
                    {copiedUrl ? '✓ Enlace copiado' : '📋 Copiar enlace de la app'}
                  </button>
                )}
              </div>
            ) : (
              <ol className="text-xs text-white/80 space-y-2 list-decimal pl-4 leading-relaxed">
                <li>Abre este link en <strong>Chrome</strong> o <strong>Edge</strong>.</li>
                <li>Toca el menú de los <strong>3 puntos (⋮)</strong> arriba a la derecha.</li>
                <li>Selecciona <strong>"Instalar aplicación"</strong> o <strong>"Agregar a la pantalla principal"</strong>.</li>
              </ol>
            )}

            <p className="text-[11px] text-cyan-300/80">
              Se abrirá en pantalla completa con el ícono de Kinetix como una app nativa, gratis y sin tiendas.
            </p>
            <button
              type="button"
              onClick={() => setShowGuide(false)}
              className="w-full py-3 rounded-xl bg-red-600 hover:bg-red-500 text-white text-xs font-black uppercase tracking-wider"
            >
              Entendido
            </button>
          </div>
        </div>
      )}
    </>
  );
};
