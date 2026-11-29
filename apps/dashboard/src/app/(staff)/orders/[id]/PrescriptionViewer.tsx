"use client";

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type PointerEvent,
  type WheelEvent,
} from "react";
import { getPrescriptionUrl } from "./actions";

const MIN_SCALE = 1;
const MAX_SCALE = 6;

type PhotoState =
  { status: "loading" } | { status: "ready"; url: string } | { status: "error"; message: string };

export function PrescriptionViewer({ photoIds }: { photoIds: string[] }) {
  const [index, setIndex] = useState(0);
  const [photos, setPhotos] = useState<Record<string, PhotoState>>({});
  const [scale, setScale] = useState(1);
  const [rotation, setRotation] = useState(0);
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const drag = useRef<{ x: number; y: number } | null>(null);

  const currentId = photoIds[index];
  const current = currentId ? photos[currentId] : undefined;

  const resetView = useCallback(() => {
    setScale(1);
    setRotation(0);
    setOffset({ x: 0, y: 0 });
  }, []);

  // Each photo is signed (and its view logged) once per page visit, when first shown.
  const load = useCallback(async (id: string) => {
    setPhotos((prev) => ({ ...prev, [id]: { status: "loading" } }));
    const result = await getPrescriptionUrl(id);
    setPhotos((prev) => ({
      ...prev,
      [id]: result.ok
        ? { status: "ready", url: result.url }
        : { status: "error", message: result.message },
    }));
  }, []);

  useEffect(() => {
    if (currentId && !photos[currentId]) void load(currentId);
  }, [currentId, photos, load]);

  const zoomBy = useCallback((factor: number) => {
    setScale((s) => Math.min(MAX_SCALE, Math.max(MIN_SCALE, s * factor)));
  }, []);

  const show = useCallback(
    (next: number) => {
      setIndex(Math.min(Math.max(next, 0), photoIds.length - 1));
      resetView();
    },
    [photoIds.length, resetView],
  );

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (event.target instanceof HTMLInputElement || event.target instanceof HTMLTextAreaElement) {
        return;
      }
      if (event.key === "+" || event.key === "=") zoomBy(1.25);
      else if (event.key === "-") zoomBy(0.8);
      else if (event.key === "0") resetView();
      else if (event.key === "r") setRotation((r) => (r + 90) % 360);
      else if (event.key === "]") show(index + 1);
      else if (event.key === "[") show(index - 1);
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [index, show, zoomBy, resetView]);

  function onWheel(event: WheelEvent<HTMLDivElement>) {
    zoomBy(event.deltaY < 0 ? 1.15 : 0.87);
  }

  function onPointerDown(event: PointerEvent<HTMLDivElement>) {
    event.currentTarget.setPointerCapture(event.pointerId);
    drag.current = { x: event.clientX - offset.x, y: event.clientY - offset.y };
  }

  function onPointerMove(event: PointerEvent<HTMLDivElement>) {
    if (!drag.current) return;
    setOffset({ x: event.clientX - drag.current.x, y: event.clientY - drag.current.y });
  }

  if (photoIds.length === 0) return <p className="empty">No photos on this order.</p>;

  return (
    <section className="viewer">
      <div className="viewer-toolbar">
        <div className="tabs" role="tablist" aria-label="Prescription photos">
          {photoIds.map((id, i) => (
            <button key={id} role="tab" aria-selected={i === index} onClick={() => show(i)}>
              Photo {i + 1}
            </button>
          ))}
        </div>
        <div className="tools">
          <button onClick={() => zoomBy(0.8)} aria-label="Zoom out">
            −
          </button>
          <span className="mono">{Math.round(scale * 100)}%</span>
          <button onClick={() => zoomBy(1.25)} aria-label="Zoom in">
            +
          </button>
          <button onClick={() => setRotation((r) => (r + 90) % 360)}>Rotate</button>
          <button onClick={resetView}>Reset</button>
        </div>
      </div>
      <div
        className="viewer-stage"
        onWheel={onWheel}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={() => (drag.current = null)}
        onPointerCancel={() => (drag.current = null)}
      >
        {(!current || current.status === "loading") && <p className="muted">Loading photo…</p>}
        {current?.status === "error" && (
          <div className="stack center">
            <p className="alert">{current.message}</p>
            {currentId && <button onClick={() => void load(currentId)}>Try again</button>}
          </div>
        )}
        {current?.status === "ready" && (
          // A plain img: the signed URL is short-lived and must not go through the Next image cache.
          <img
            src={current.url}
            alt={`Prescription photo ${index + 1}`}
            draggable={false}
            style={{
              transform: `translate(${offset.x}px, ${offset.y}px) scale(${scale}) rotate(${rotation}deg)`,
            }}
          />
        )}
      </div>
      <p className="muted small">
        Scroll to zoom, drag to pan. Keys: <kbd>+</kbd> <kbd>−</kbd> <kbd>0</kbd> reset,{" "}
        <kbd>r</kbd> rotate, <kbd>[</kbd> <kbd>]</kbd> previous or next photo.
      </p>
    </section>
  );
}
