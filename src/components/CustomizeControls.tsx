import React from 'react';
import { Minus, Plus } from 'lucide-react';
import { CAKE_FLAVORS, CakeFlavorId } from '../types/cake';

interface CustomizeControlsProps {
  candleCount: number;
  onCandleCountChange: (count: number) => void;
  flavorId: CakeFlavorId;
  onFlavorChange: (flavor: CakeFlavorId) => void;
  wishText: string;
  onWishTextChange: (text: string) => void;
  sensitivity: number;
  onSensitivityChange: (val: number) => void;
}

const PRESET_CANDLES = [1, 10, 25, 40, 55, 80];

export const CustomizeControls: React.FC<CustomizeControlsProps> = ({
  candleCount,
  onCandleCountChange,
  flavorId,
  onFlavorChange,
  wishText,
  onWishTextChange,
  sensitivity,
  onSensitivityChange,
}) => {
  return (
    <div className="space-y-6">
      {/* Birthday wish title */}
      <div>
        <label
          htmlFor="wish-input"
          className="block text-sm font-medium text-[#e8dfd5] mb-2"
        >
          Dedicatoria
        </label>
        <input
          id="wish-input"
          type="text"
          maxLength={40}
          value={wishText}
          onChange={(e) => onWishTextChange(e.target.value)}
          placeholder="¡Feliz Cumpleaños!"
          className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl bg-[#221a27] border border-white/10 text-[#faf4ec] placeholder-[#8f8496] text-sm focus:outline-none focus:border-amber-400/70"
        />
      </div>

      {/* Candle count (1 to 100) */}
      <div className="space-y-2.5">
        <div className="flex items-center justify-between">
          <label
            htmlFor="candle-count-slider"
            className="text-sm font-medium text-[#e8dfd5]"
          >
            Cantidad de velas
          </label>
          <span className="text-sm font-semibold text-amber-300 tabular-nums">
            {candleCount} {candleCount === 1 ? 'vela' : 'velas'}
          </span>
        </div>

        <input
          id="candle-count-slider"
          type="range"
          min={1}
          max={100}
          step={1}
          value={candleCount}
          onChange={(e) => onCandleCountChange(parseInt(e.target.value, 10))}
          className="w-full h-2 rounded-lg appearance-none bg-[#2b2131] accent-amber-400 cursor-pointer"
        />

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => onCandleCountChange(Math.max(1, candleCount - 1))}
            disabled={candleCount <= 1}
            aria-label="Menos velas"
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl bg-[#221a27] border border-white/10 text-[#faf4ec] hover:bg-[#2d2334] disabled:opacity-40 transition-colors cursor-pointer"
          >
            <Minus className="w-4 h-4" />
          </button>

          <div className="flex-1 grid grid-cols-6 gap-1.5">
            {PRESET_CANDLES.map((num) => (
              <button
                key={num}
                type="button"
                onClick={() => onCandleCountChange(num)}
                className={`min-h-[44px] rounded-xl text-xs sm:text-sm font-medium tabular-nums transition-colors cursor-pointer whitespace-nowrap ${
                  candleCount === num
                    ? 'bg-amber-400 text-[#1a131d] font-semibold'
                    : 'bg-[#221a27] border border-white/10 text-[#d8ced9] hover:bg-[#2d2334]'
                }`}
              >
                {num}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => onCandleCountChange(Math.min(100, candleCount + 1))}
            disabled={candleCount >= 100}
            aria-label="Más velas"
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl bg-[#221a27] border border-white/10 text-[#faf4ec] hover:bg-[#2d2334] disabled:opacity-40 transition-colors cursor-pointer"
          >
            <Plus className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Cake Flavor */}
      <div>
        <span className="block text-sm font-medium text-[#e8dfd5] mb-2">
          Sabor del pastel
        </span>
        <div className="grid grid-cols-2 gap-2">
          {(Object.keys(CAKE_FLAVORS) as CakeFlavorId[]).map((key) => {
            const flavor = CAKE_FLAVORS[key];
            const active = flavorId === key;
            return (
              <button
                key={key}
                type="button"
                onClick={() => onFlavorChange(key)}
                className={`min-h-[44px] px-3 py-2 rounded-xl text-left text-sm font-medium flex items-center gap-2.5 transition-colors cursor-pointer ${
                  active
                    ? 'bg-[#2e2334] border border-amber-400/70 text-[#faf4ec]'
                    : 'bg-[#221a27] border border-white/10 text-[#c9becb] hover:bg-[#2a2030]'
                }`}
              >
                <span
                  className="w-4 h-4 rounded-full shrink-0 border border-white/20"
                  style={{ backgroundColor: flavor.spongeTop }}
                  aria-hidden="true"
                />
                <span className="truncate">{flavor.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Microphone Sensitivity */}
      <div>
        <div className="flex items-center justify-between mb-2">
          <label
            htmlFor="mic-sensitivity"
            className="text-sm font-medium text-[#e8dfd5]"
          >
            Sensibilidad del soplido
          </label>
          <span className="text-xs text-[#b5a8b9] tabular-nums">
            {sensitivity < 0.45
              ? 'Muy baja (PC / ruido)'
              : sensitivity < 0.85
                ? 'Moderada'
                : sensitivity > 1.2
                  ? 'Alta'
                  : 'Normal'}
          </span>
        </div>
        <input
          id="mic-sensitivity"
          type="range"
          min={0.15}
          max={1.6}
          step={0.05}
          value={sensitivity}
          onChange={(e) => onSensitivityChange(parseFloat(e.target.value))}
          className="w-full h-2 rounded-lg appearance-none bg-[#2b2131] accent-amber-400 cursor-pointer"
        />
        <div className="flex justify-between text-xs text-[#8f8496] mt-1.5">
          <span>Mínima (anti-ruido)</span>
          <span>Máxima</span>
        </div>
      </div>
    </div>
  );
};
