import { PointerEvent, useEffect, useId, useRef } from 'react';

interface SignaturePadProps {
  value: string;
  onChange: (value: string) => void;
}

export default function SignaturePad({ value, onChange }: SignaturePadProps) {
  const helpId = useId();
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const wrapperRef = useRef<HTMLDivElement | null>(null);
  const isDrawingRef = useRef(false);
  const activePointerIdRef = useRef<number | null>(null);
  const latestValueRef = useRef(value);
  const savedSignatureRef = useRef(value);

  useEffect(() => {
    latestValueRef.current = value;
    savedSignatureRef.current = value;
  }, [value]);

  useEffect(() => {
    const canvas = canvasRef.current;
    const wrapper = wrapperRef.current;
    if (!canvas) {
      return;
    }

    const context = canvas.getContext('2d');
    if (!context || !wrapper) {
      return;
    }

    const renderCanvas = () => {
      const previousSnapshot =
        canvas.width > 0 && canvas.height > 0 ? canvas.toDataURL('image/png') : '';
      const width = Math.max(Math.floor(wrapper.clientWidth), 280);
      const height = width < 480 ? 180 : 220;
      const ratio = typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1;

      canvas.width = Math.floor(width * ratio);
      canvas.height = Math.floor(height * ratio);
      canvas.style.height = `${height}px`;

      context.setTransform(ratio, 0, 0, ratio, 0, 0);
      context.lineWidth = 2.6;
      context.lineCap = 'round';
      context.lineJoin = 'round';
      context.strokeStyle = '#1d4ed8';
      context.fillStyle = '#eff6ff';
      context.clearRect(0, 0, width, height);
      context.fillRect(0, 0, width, height);

      const imageSource = savedSignatureRef.current || latestValueRef.current || previousSnapshot;
      if (!imageSource) {
        return;
      }

      const image = new Image();
      image.onload = () => {
        context.drawImage(image, 0, 0, width, height);
      };
      image.src = imageSource;
    };

    renderCanvas();

    if (typeof ResizeObserver === 'undefined') {
      window.addEventListener('resize', renderCanvas);
      return () => {
        window.removeEventListener('resize', renderCanvas);
      };
    }

    const resizeObserver = new ResizeObserver(() => {
      renderCanvas();
    });

    resizeObserver.observe(wrapper);

    return () => {
      resizeObserver.disconnect();
    };
  }, [value]);

  const getPoint = (event: PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) {
      return { x: 0, y: 0 };
    }

    const rectangle = canvas.getBoundingClientRect();
    return {
      x: event.clientX - rectangle.left,
      y: event.clientY - rectangle.top,
    };
  };

  const startDraw = (event: PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    const context = canvas?.getContext('2d');
    if (!canvas || !context) {
      return;
    }

    event.preventDefault();
    activePointerIdRef.current = event.pointerId;
    canvas.setPointerCapture(event.pointerId);
    const point = getPoint(event);
    isDrawingRef.current = true;
    context.beginPath();
    context.moveTo(point.x, point.y);
    context.lineTo(point.x + 0.01, point.y + 0.01);
    context.stroke();
  };

  const draw = (event: PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    const context = canvas?.getContext('2d');
    if (!canvas || !context || !isDrawingRef.current || activePointerIdRef.current !== event.pointerId) {
      return;
    }

    event.preventDefault();
    const point = getPoint(event);
    context.lineTo(point.x, point.y);
    context.stroke();
  };

  const stopDraw = (event: PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas || activePointerIdRef.current !== event.pointerId) {
      return;
    }

    event.preventDefault();
    if (canvas.hasPointerCapture(event.pointerId)) {
      canvas.releasePointerCapture(event.pointerId);
    }
    activePointerIdRef.current = null;
    if (!isDrawingRef.current) {
      return;
    }

    isDrawingRef.current = false;
    const nextValue = canvas.toDataURL('image/png');
    savedSignatureRef.current = nextValue;
    onChange(nextValue);
  };

  const clearCanvas = () => {
    const canvas = canvasRef.current;
    const context = canvas?.getContext('2d');
    if (!canvas || !context) {
      return;
    }

    const width = canvas.getBoundingClientRect().width;
    const height = canvas.getBoundingClientRect().height;
    context.lineWidth = 2.6;
    context.lineCap = 'round';
    context.lineJoin = 'round';
    context.strokeStyle = '#1d4ed8';
    context.fillStyle = '#eff6ff';
    context.clearRect(0, 0, width, height);
    context.fillStyle = '#eff6ff';
    context.fillRect(0, 0, width, height);
    savedSignatureRef.current = '';
    onChange('');
  };

  return (
    <section className="rounded-[1.2rem] border border-[var(--bd)] bg-[var(--card-bg)] p-4 shadow-sm sm:rounded-[1.4rem] sm:p-5">
      <div className="mb-3 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="font-bold text-[var(--tx-1)]">Signature manuscrite</h2>
          <p className="text-xs leading-6 text-[var(--tx-3)] sm:text-sm sm:leading-7">
            Utilisable au doigt sur smartphone, sur tablette ou à la souris.
          </p>
        </div>
        <button
          type="button"
          onClick={clearCanvas}
          className="w-full rounded-xl border border-[var(--bd-hi)] px-3 py-2 text-sm font-semibold text-[var(--tx-2)] hover:border-blue-400 hover:text-[var(--accent)] sm:w-auto"
        >
          Effacer
        </button>
      </div>
      <div className="mb-3 rounded-[1rem] border border-[var(--accent-subtle)] bg-[var(--badge-info-bg)] px-4 py-3 text-sm text-[var(--badge-info-tx)] sm:rounded-[1.1rem]">
        <p id={helpId}>Signez dans la zone ci-dessous avant de poursuivre. Si vous ne pouvez pas tracer votre signature, demandez au formateur de vous accompagner pour l’émargement.</p>
      </div>
      <div ref={wrapperRef}>
        <canvas
          role="img"
          aria-label="Zone de signature manuscrite au doigt, au stylet ou à la souris"
          aria-describedby={helpId}
          ref={canvasRef}
          onPointerDown={startDraw}
          onPointerMove={draw}
          onPointerUp={stopDraw}
          onPointerCancel={stopDraw}
          className="h-[180px] w-full rounded-[1.2rem] border border-dashed border-[var(--accent-border)] bg-[var(--badge-info-bg)] touch-none sm:h-[220px]"
        />
      </div>
    </section>
  );
}
