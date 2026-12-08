import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Flame,
  Mic,
  QrCode,
  RotateCcw,
  SlidersHorizontal,
  Volume2,
  VolumeX,
  Wind,
  X,
} from 'lucide-react';
import { CakeCanvas } from './components/CakeCanvas';
import { CustomizeControls } from './components/CustomizeControls';
import { QrModal } from './components/QrModal';
import { useBlowDetector } from './hooks/useBlowDetector';
import { CakeFlavorId } from './types/cake';
import {
  playCelebrationChime,
  playRelightSound,
  playSnuffSound,
  stopCelebration,
  unlockSoundEffects,
} from './utils/soundEffects';

interface SavedPrefs {
  candleCount: number;
  flavorId: CakeFlavorId;
  wishText: string;
  sensitivity: number;
  soundEnabled: boolean;
}

const PREFS_KEY = 'sopla_velas_prefs_v2';

function loadPrefs(): SavedPrefs {
  try {
    const raw = localStorage.getItem(PREFS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<SavedPrefs>;
      return {
        candleCount: Math.min(100, Math.max(1, Number(parsed.candleCount) || 5)),
        flavorId:
          parsed.flavorId && ['strawberry', 'chocolate', 'vanilla', 'pistachio'].includes(parsed.flavorId)
            ? parsed.flavorId
            : 'strawberry',
        wishText: typeof parsed.wishText === 'string' ? parsed.wishText : '¡Feliz Cumpleaños!',
        sensitivity: Math.min(1.6, Math.max(0.15, Number(parsed.sensitivity) || 0.7)),
        soundEnabled: typeof parsed.soundEnabled === 'boolean' ? parsed.soundEnabled : true,
      };
    }
  } catch {
    // ignore storage errors
  }
  return {
    candleCount: 5,
    flavorId: 'strawberry',
    wishText: '¡Feliz Cumpleaños!',
    sensitivity: 0.7,
    soundEnabled: true,
  };
}

export default function App() {
  const initialPrefs = useRef(loadPrefs()).current;

  const [candleCount, setCandleCount] = useState<number>(initialPrefs.candleCount);
  const [flavorId, setFlavorId] = useState<CakeFlavorId>(initialPrefs.flavorId);
  const [wishText, setWishText] = useState<string>(initialPrefs.wishText);
  const [sensitivity, setSensitivity] = useState<number>(initialPrefs.sensitivity);
  const [soundEnabled, setSoundEnabled] = useState<boolean>(initialPrefs.soundEnabled);

  const [litCount, setLitCount] = useState<number>(initialPrefs.candleCount);
  const [relightToken, setRelightToken] = useState<number>(0);
  const [sheetOpen, setSheetOpen] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.innerWidth >= 1280 : false
  );
  const [qrOpen, setQrOpen] = useState<boolean>(false);

  const { micStatus, errorMessage, blowIntensity, startMic } = useBlowDetector({
    sensitivity,
  });

  // Auto-open microphone as soon as the app loads
  useEffect(() => {
    void startMic();
  }, [startMic]);

  // Unlock celebration AudioContext on first touch/click (required by Safari iOS/iPadOS)
  useEffect(() => {
    const unlock = () => {
      unlockSoundEffects();
      window.removeEventListener('touchend', unlock);
      window.removeEventListener('click', unlock);
    };
    window.addEventListener('touchend', unlock, { passive: true });
    window.addEventListener('click', unlock, { passive: true });
    return () => {
      window.removeEventListener('touchend', unlock);
      window.removeEventListener('click', unlock);
    };
  }, []);

  // Save preferences locally
  useEffect(() => {
    try {
      localStorage.setItem(
        PREFS_KEY,
        JSON.stringify({ candleCount, flavorId, wishText, sensitivity, soundEnabled })
      );
    } catch {
      // ignore storage errors
    }
  }, [candleCount, flavorId, wishText, sensitivity, soundEnabled]);

  const combinedBlow = blowIntensity;
  const allExtinguished = litCount === 0;

  const handleRelightAll = useCallback(() => {
    stopCelebration();
    setRelightToken((t) => t + 1);
    playRelightSound(soundEnabled);
  }, [soundEnabled]);

  const handleCandleSnuffed = useCallback(() => {
    playSnuffSound(soundEnabled);
  }, [soundEnabled]);

  const handleCandleToggled = useCallback(
    (lit: boolean) => {
      if (lit) {
        playRelightSound(soundEnabled);
      } else {
        playSnuffSound(soundEnabled);
      }
    },
    [soundEnabled]
  );

  const handleAllExtinguished = useCallback(() => {
    playCelebrationChime(soundEnabled);
  }, [soundEnabled]);

  const blowPercent = Math.round(combinedBlow * 100);

  return (
    <div className="min-h-dvh flex flex-col bg-[#140f17] text-[#faf4ec] overflow-x-hidden">
      {/* Compact Top App Bar (<= 56px on mobile) */}
      <header className="pt-safe px-4 sm:px-6 h-14 flex items-center justify-between border-b border-white/[0.07] bg-[#140f17]/90 backdrop-blur-md sticky top-0 z-30">
        <div className="flex items-center gap-3 min-w-0">
          <span className="font-display text-lg font-bold tracking-tight text-[#faf4ec] whitespace-nowrap shrink-0">
            Sopla las Velas
          </span>
          <span className="text-xs text-[#b5a8b9] tabular-nums whitespace-nowrap hidden sm:inline">
            · {litCount} / {candleCount} encendidas
          </span>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <span className="text-xs text-[#b5a8b9] tabular-nums mr-1 sm:hidden whitespace-nowrap">
            {litCount}/{candleCount}
          </span>
          <button
            type="button"
            onClick={() => setQrOpen(true)}
            aria-label="Mostrar código QR para celular"
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-[#d8ced9] hover:text-[#faf4ec] hover:bg-white/[0.06] transition-colors cursor-pointer"
          >
            <QrCode className="w-5 h-5" />
          </button>

          <button
            type="button"
            onClick={() => setSoundEnabled((s) => !s)}
            aria-label={soundEnabled ? 'Silenciar sonidos' : 'Activar sonidos'}
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-[#d8ced9] hover:text-[#faf4ec] hover:bg-white/[0.06] transition-colors cursor-pointer"
          >
            {soundEnabled ? <Volume2 className="w-5 h-5" /> : <VolumeX className="w-5 h-5" />}
          </button>

          <button
            type="button"
            onClick={() => setSheetOpen((prev) => !prev)}
            aria-label={sheetOpen ? 'Ocultar ajustes' : 'Ajustes del pastel'}
            aria-expanded={sheetOpen}
            className={`min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl transition-colors cursor-pointer ${
              sheetOpen
                ? 'bg-white/10 text-amber-300'
                : 'text-[#d8ced9] hover:text-[#faf4ec] hover:bg-white/[0.06]'
            }`}
          >
            <SlidersHorizontal className="w-5 h-5" />
          </button>
        </div>
      </header>

      {/* Main Content: Full-stage on mobile/iPad, expandable 2-column on wide desktop */}
      <main className="flex-1 w-full max-w-6xl mx-auto flex flex-col xl:grid xl:grid-cols-12 xl:gap-8 xl:px-6 xl:py-6">
        {/* Cake Stage */}
        <section
          className={`flex-1 flex flex-col xl:bg-[#1b1420] xl:border xl:border-white/[0.07] xl:rounded-3xl overflow-hidden relative ${
            sheetOpen ? 'xl:col-span-7 2xl:col-span-8' : 'xl:col-span-12'
          }`}
        >
          {/* Greeting Headline */}
          <div className="px-4 pt-3 sm:pt-5 pb-1 text-center z-10 pointer-events-none">
            <h1 className="font-display text-2xl sm:text-3xl lg:text-4xl font-bold tracking-tight text-[#faf4ec] text-balance">
              {wishText.trim() || '¡Feliz Cumpleaños!'}
            </h1>
            <p className="mt-1 text-xs sm:text-sm text-[#c7bacb] max-w-md mx-auto">
              {allExtinguished
                ? '¡Todas las velas se apagaron! Que se cumpla tu deseo.'
                : micStatus === 'active'
                  ? 'Sopla hacia el micrófono; entre más fuerte soples, más rápido se apagan.'
                  : micStatus === 'suspended'
                    ? 'Toca la pantalla o el botón de abajo para activar el audio del micrófono.'
                    : micStatus === 'denied'
                      ? 'Permite el acceso al micrófono para poder soplar las velas.'
                      : 'Activando el micrófono para detectar tu soplido...'}
            </p>
          </div>

          {/* Interactive Canvas */}
          <div className="flex-1 min-h-[220px] sm:min-h-[360px] xl:min-h-[450px] relative">
            <CakeCanvas
              candleCount={candleCount}
              flavorId={flavorId}
              blowIntensity={combinedBlow}
              relightToken={relightToken}
              onLitCountChange={setLitCount}
              onCandleSnuffed={handleCandleSnuffed}
              onCandleToggled={handleCandleToggled}
              onAllExtinguished={handleAllExtinguished}
            />
          </div>

          {/* Bottom Thumb Zone Controls (Mobile & Desktop Stage Footer) */}
          <div className="px-4 sm:px-6 pb-safe pt-2 pb-4 bg-gradient-to-t from-[#140f17] via-[#140f17]/95 to-transparent xl:from-[#1b1420] xl:via-[#1b1420]/95 z-20">
            {/* Live Blow Intensity Meter */}
            <div className="max-w-md mx-auto mb-3">
              <div className="flex items-center justify-between text-xs text-[#b5a8b9] mb-1.5">
                <span className="flex items-center gap-1.5">
                  <Wind className="w-3.5 h-3.5 text-amber-300" />
                  <span>
                    {combinedBlow > 0.08
                      ? 'Soplando'
                      : micStatus === 'active'
                        ? 'Micrófono escuchando'
                        : 'Fuerza del soplido'}
                  </span>
                </span>
                <span className="tabular-nums font-medium text-[#e8dfd5]">{blowPercent}%</span>
              </div>
              <div className="h-2 w-full rounded-full bg-white/[0.08] overflow-hidden">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-amber-300 via-amber-400 to-orange-500 transition-[width] duration-75"
                  style={{ width: `${blowPercent}%` }}
                />
              </div>
            </div>

            {/* Mic Permission Error Message if any */}
            {errorMessage && (
              <p className="max-w-md mx-auto mb-3 text-xs text-amber-200/90 text-center">
                {errorMessage}
              </p>
            )}

            {/* Primary Thumb-Friendly Action Row */}
            {(allExtinguished || micStatus !== 'active' || litCount < candleCount) && (
              <div className="max-w-md mx-auto flex flex-col sm:flex-row gap-2.5">
                {allExtinguished ? (
                  <button
                    type="button"
                    onClick={handleRelightAll}
                    className="w-full min-h-[48px] px-5 py-3 rounded-2xl bg-amber-400 hover:bg-amber-300 active:scale-[0.98] text-[#1a131d] font-semibold text-sm flex items-center justify-center gap-2 transition-all cursor-pointer whitespace-nowrap"
                  >
                    <Flame className="w-4 h-4" />
                    <span>Volver a encender velas</span>
                  </button>
                ) : (
                  <>
                    {micStatus !== 'active' && (
                      <button
                        type="button"
                        onClick={startMic}
                        disabled={micStatus === 'requesting' || micStatus === 'unsupported'}
                        className="flex-1 min-h-[48px] px-5 py-3 rounded-2xl bg-amber-400 hover:bg-amber-300 active:scale-[0.98] disabled:opacity-50 text-[#1a131d] font-semibold text-sm flex items-center justify-center gap-2 transition-all cursor-pointer whitespace-nowrap"
                      >
                        <Mic className="w-4 h-4" />
                        <span>
                          {micStatus === 'requesting'
                            ? 'Conectando...'
                            : micStatus === 'suspended'
                              ? 'Tocar para activar audio'
                              : 'Permitir micrófono'}
                        </span>
                      </button>
                    )}

                    {litCount < candleCount && (
                      <button
                        type="button"
                        onClick={handleRelightAll}
                        className="flex-1 min-h-[48px] px-4 py-3 rounded-2xl bg-[#251d2b] hover:bg-[#302638] border border-white/10 text-[#faf4ec] font-medium text-sm flex items-center justify-center gap-2 transition-colors cursor-pointer whitespace-nowrap"
                      >
                        <RotateCcw className="w-4 h-4" />
                        <span>Encender todas</span>
                      </button>
                    )}
                  </>
                )}
              </div>
            )}
          </div>
        </section>

        {/* Wide Desktop Customization Panel (toggleable) */}
        {sheetOpen && (
          <aside className="hidden xl:flex xl:col-span-5 2xl:col-span-4 flex-col justify-between bg-[#1b1420] border border-white/[0.07] rounded-3xl p-6">
            <div>
              <div className="flex items-start justify-between gap-2 mb-1">
                <h2 className="font-display text-xl font-bold text-[#faf4ec]">
                  Personaliza tu pastel
                </h2>
                <button
                  type="button"
                  onClick={() => setSheetOpen(false)}
                  aria-label="Ocultar ajustes"
                  className="min-h-[44px] min-w-[44px] -mt-2 -mr-2 flex items-center justify-center rounded-xl text-[#c9becb] hover:bg-white/10 cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
              <p className="text-sm text-[#b5a8b9] mb-6">
                Ajusta las velas, el sabor o la sensibilidad antes de soplar. Toca cualquier vela para encenderla o apagarla.
              </p>

              <CustomizeControls
                candleCount={candleCount}
                onCandleCountChange={setCandleCount}
                flavorId={flavorId}
                onFlavorChange={setFlavorId}
                wishText={wishText}
                onWishTextChange={setWishText}
                sensitivity={sensitivity}
                onSensitivityChange={setSensitivity}
              />
            </div>

            <div className="pt-6 mt-6 border-t border-white/[0.08] flex items-center justify-between text-xs text-[#9c8fa1]">
              <span>Toca una vela en el pastel para probar</span>
              <button
                type="button"
                onClick={handleRelightAll}
                className="text-amber-300 hover:text-amber-200 font-medium cursor-pointer whitespace-nowrap"
              >
                Encender todas
              </button>
            </div>
          </aside>
        )}
      </main>

      {/* Mobile & iPad Bottom Sheet / Modal for Customization */}
      {sheetOpen && (
        <div
          className="fixed inset-0 z-50 xl:hidden flex flex-col justify-end sm:items-center sm:justify-center sm:p-6 bg-black/60 backdrop-blur-sm"
          onClick={() => setSheetOpen(false)}
        >
          <div
            className="w-full sm:max-w-md bg-[#1b1420] border-t sm:border border-white/10 rounded-t-3xl sm:rounded-3xl px-5 pt-3 sm:pt-5 pb-safe max-h-[85dvh] overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="w-10 h-1.5 bg-white/20 rounded-full mx-auto mb-4 sm:hidden" />
            <div className="flex items-center justify-between mb-5">
              <h2 className="font-display text-lg font-bold text-[#faf4ec]">
                Personalizar pastel
              </h2>
              <button
                type="button"
                onClick={() => setSheetOpen(false)}
                aria-label="Cerrar panel"
                className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-[#c9becb] hover:bg-white/10 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <CustomizeControls
              candleCount={candleCount}
              onCandleCountChange={setCandleCount}
              flavorId={flavorId}
              onFlavorChange={setFlavorId}
              wishText={wishText}
              onWishTextChange={setWishText}
              sensitivity={sensitivity}
              onSensitivityChange={setSensitivity}
            />

            <button
              type="button"
              onClick={() => setSheetOpen(false)}
              className="w-full min-h-[48px] mt-6 mb-2 rounded-2xl bg-amber-400 text-[#1a131d] font-semibold text-sm flex items-center justify-center cursor-pointer"
            >
              Listo
            </button>
          </div>
        </div>
      )}

      <QrModal open={qrOpen} onClose={() => setQrOpen(false)} />
    </div>
  );
}
