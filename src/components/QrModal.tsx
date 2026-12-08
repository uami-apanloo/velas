import React, { useEffect, useState } from 'react';
import { Check, Copy, X } from 'lucide-react';
import QRCode from 'qrcode';

interface QrModalProps {
  open: boolean;
  onClose: () => void;
}

function getMobileTargetUrl(): string {
  if (typeof window === 'undefined') {
    return 'https://ais-dev-p2gclv56ssefg5rohausdb-484710324923.us-east5.run.app';
  }
  return window.location.href;
}

export const QrModal: React.FC<QrModalProps> = ({ open, onClose }) => {
  const [dataUrl, setDataUrl] = useState<string>('');
  const [copied, setCopied] = useState(false);
  const targetUrl = getMobileTargetUrl();

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    QRCode.toDataURL(targetUrl, {
      width: 260,
      margin: 2,
      color: {
        dark: '#140f17',
        light: '#ffffff',
      },
      errorCorrectionLevel: 'M',
    })
      .then((url) => {
        if (!cancelled) setDataUrl(url);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [open, targetUrl]);

  if (!open) return null;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(targetUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // ignore clipboard errors
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="w-full max-w-sm bg-[#1b1420] border border-white/10 rounded-3xl p-6 text-center shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between mb-4">
          <h2 className="font-display text-lg font-bold text-[#faf4ec]">
            Abrir en tu celular
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar código QR"
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-[#c9becb] hover:bg-white/10 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <p className="text-sm text-[#c7bacb] mb-5">
          Escanea este código con la cámara de tu teléfono para probar la app directamente.
        </p>

        <div className="inline-flex items-center justify-center p-3.5 bg-white rounded-2xl mb-5">
          {dataUrl ? (
            <img
              src={dataUrl}
              alt="Código QR para abrir Sopla las Velas en tu celular"
              className="w-56 h-56 block"
            />
          ) : (
            <div className="w-56 h-56 flex items-center justify-center text-sm text-slate-600">
              Generando QR...
            </div>
          )}
        </div>

        <button
          type="button"
          onClick={handleCopy}
          className="w-full min-h-[44px] px-4 py-2.5 rounded-xl bg-[#251d2b] hover:bg-[#302638] border border-white/10 text-sm font-medium text-[#faf4ec] flex items-center justify-center gap-2 transition-colors cursor-pointer"
        >
          {copied ? (
            <>
              <Check className="w-4 h-4 text-emerald-400" />
              <span>Enlace copiado</span>
            </>
          ) : (
            <>
              <Copy className="w-4 h-4" />
              <span>Copiar enlace</span>
            </>
          )}
        </button>
      </div>
    </div>
  );
};
