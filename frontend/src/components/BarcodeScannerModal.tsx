import { useEffect, useRef, useState } from 'react';
import { BrowserMultiFormatReader, type IScannerControls } from '@zxing/browser';
import { Camera, X } from 'lucide-react';

interface BarcodeScannerModalProps {
  open: boolean;
  onClose: () => void;
  onDetected: (code: string) => void;
  title?: string;
}

export function BarcodeScannerModal({
  open,
  onClose,
  onDetected,
  title = 'Ler Código de Barras'
}: BarcodeScannerModalProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const controlsRef = useRef<IScannerControls | null>(null);
  const onDetectedRef = useRef(onDetected);
  onDetectedRef.current = onDetected;
  const handledRef = useRef(false);

  const [error, setError] = useState('');
  const [starting, setStarting] = useState(true);

  useEffect(() => {
    if (!open) return;

    handledRef.current = false;
    setError('');
    setStarting(true);

    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setStarting(false);
      setError(
        'Câmera indisponível neste navegador ou conexão sem HTTPS. Para usar a câmera pelo celular na rede Wi-Fi, acesse via HTTPS ou localhost.'
      );
      return;
    }

    let cancelled = false;
    const reader = new BrowserMultiFormatReader();

    const startScanner = async () => {
      try {
        if (!videoRef.current) return;
        const controls = await reader.decodeFromConstraints(
          {
            video: {
              facingMode: { ideal: 'environment' },
              width: { ideal: 1280 },
              height: { ideal: 720 }
            }
          },
          videoRef.current,
          (result, _err, ctrl) => {
            if (cancelled || handledRef.current) return;
            if (result) {
              handledRef.current = true;
              ctrl.stop();
              controlsRef.current = null;
              if (typeof navigator.vibrate === 'function') {
                navigator.vibrate(100);
              }
              onDetectedRef.current(result.getText());
            }
          }
        );

        if (cancelled) {
          controls.stop();
          return;
        }
        controlsRef.current = controls;
        setStarting(false);
      } catch (err: unknown) {
        if (cancelled) return;
        setStarting(false);
        const name = err instanceof Error ? err.name : '';
        if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
          setError('Permissão da câmera negada. Libere o acesso à câmera nas configurações do navegador.');
        } else if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
          setError('Nenhuma câmera foi encontrada neste dispositivo.');
        } else {
          setError('Não foi possível iniciar a câmera. Verifique se outro aplicativo está usando-a.');
        }
      }
    };

    startScanner();

    return () => {
      cancelled = true;
      controlsRef.current?.stop();
      controlsRef.current = null;
      if (videoRef.current && videoRef.current.srcObject) {
        const stream = videoRef.current.srcObject as MediaStream;
        stream.getTracks().forEach((track) => track.stop());
        videoRef.current.srcObject = null;
      }
    };
  }, [open]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 bg-black/80 flex items-center justify-center p-4 z-50">
      <div className="bg-white rounded-2xl max-w-md w-full overflow-hidden shadow-2xl">
        <div className="px-4 py-3 bg-slate-900 text-white flex items-center justify-between">
          <div className="flex items-center gap-2 font-semibold text-sm">
            <Camera className="w-4 h-4 text-emerald-400" />
            {title}
          </div>
          <button type="button" onClick={onClose} aria-label="Fechar câmera" className="p-1 rounded-lg hover:bg-slate-800">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-4 space-y-3">
          {error ? (
            <div className="p-4 rounded-xl bg-red-50 border border-red-200 text-red-800 text-sm">
              {error}
            </div>
          ) : (
            <div className="relative rounded-xl overflow-hidden bg-black aspect-[4/3]">
              <video ref={videoRef} playsInline muted autoPlay className="w-full h-full object-cover" />
              <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
                <div className="w-3/4 h-24 border-2 border-emerald-400 rounded-lg shadow-[0_0_0_9999px_rgba(0,0,0,0.35)]" />
              </div>
              {starting && (
                <div className="absolute inset-0 flex items-center justify-center bg-black/60 text-white text-xs">
                  Abrindo câmera...
                </div>
              )}
            </div>
          )}

          <p className="text-xs text-slate-500 text-center">
            Aponte a câmera traseira para o código de barras (EAN-13) dentro da área verde.
          </p>

          <button type="button" onClick={onClose} className="w-full py-2.5 rounded-xl border border-slate-300 text-sm font-semibold text-slate-700 hover:bg-slate-50">
            Cancelar
          </button>
        </div>
      </div>
    </div>
  );
}
