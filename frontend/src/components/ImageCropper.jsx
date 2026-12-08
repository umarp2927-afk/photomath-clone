import React, { useState, useRef, useEffect } from 'react';
import { Check, RotateCcw, X } from 'lucide-react';

// Interactive photo cropper supporting both mouse and touch (Pointer Events)
export default function ImageCropper({ imageSrc, onApply, onCancel }) {
  const containerRef = useRef(null);
  const imgRef = useRef(null);

  // Crop rectangle stored as percentages (0 to 100) of the displayed image
  const [crop, setCrop] = useState({ x: 10, y: 15, width: 80, height: 70 });
  const dragRef = useRef(null);

  const clamp = (val, min, max) => Math.max(min, Math.min(max, val));

  const startDrag = (type, e) => {
    e.preventDefault();
    e.stopPropagation();
    const rect = imgRef.current?.getBoundingClientRect();
    if (!rect || rect.width === 0 || rect.height === 0) return;

    dragRef.current = {
      type,
      startX: e.clientX,
      startY: e.clientY,
      startCrop: { ...crop },
      imgRect: rect,
    };
  };

  useEffect(() => {
    const onPointerMove = (e) => {
      const drag = dragRef.current;
      if (!drag) return;

      const dx = ((e.clientX - drag.startX) / drag.imgRect.width) * 100;
      const dy = ((e.clientY - drag.startY) / drag.imgRect.height) * 100;
      const s = drag.startCrop;
      const minSize = 10;

      if (drag.type === 'move') {
        setCrop({
          ...s,
          x: clamp(s.x + dx, 0, 100 - s.width),
          y: clamp(s.y + dy, 0, 100 - s.height),
        });
        return;
      }

      let { x, y, width, height } = s;

      if (drag.type.includes('e')) {
        width = clamp(s.width + dx, minSize, 100 - s.x);
      }
      if (drag.type.includes('s')) {
        height = clamp(s.height + dy, minSize, 100 - s.y);
      }
      if (drag.type.includes('w')) {
        const newX = clamp(s.x + dx, 0, s.x + s.width - minSize);
        width = s.width + (s.x - newX);
        x = newX;
      }
      if (drag.type.includes('n')) {
        const newY = clamp(s.y + dy, 0, s.y + s.height - minSize);
        height = s.height + (s.y - newY);
        y = newY;
      }

      setCrop({ x, y, width, height });
    };

    const onPointerUp = () => {
      dragRef.current = null;
    };

    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
    return () => {
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
    };
  }, []);

  const handleApply = () => {
    const img = imgRef.current;
    if (!img) return;

    const sx = (crop.x / 100) * img.naturalWidth;
    const sy = (crop.y / 100) * img.naturalHeight;
    const sw = (crop.width / 100) * img.naturalWidth;
    const sh = (crop.height / 100) * img.naturalHeight;

    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(sw));
    canvas.height = Math.max(1, Math.round(sh));

    const ctx = canvas.getContext('2d');
    ctx.drawImage(img, sx, sy, sw, sh, 0, 0, canvas.width, canvas.height);

    canvas.toBlob(
      (blob) => {
        if (!blob) return;
        const croppedFile = new File([blob], 'cropped-math.png', { type: 'image/png' });
        const previewUrl = canvas.toDataURL('image/png');
        onApply(croppedFile, previewUrl);
      },
      'image/png',
      0.95
    );
  };

  return (
    <div className="cropper-wrap">
      <div className="cropper-hint">
        Drag the box or corners to frame a single equation
      </div>

      <div className="cropper-stage" ref={containerRef}>
        <div className="cropper-img-box">
          <img
            ref={imgRef}
            src={imageSrc}
            alt="Crop math problem"
            draggable={false}
          />

          {/* Dimmed masks around the selected area */}
          <div className="crop-mask" style={{ top: 0, left: 0, right: 0, height: `${crop.y}%` }} />
          <div
            className="crop-mask"
            style={{ top: `${crop.y + crop.height}%`, left: 0, right: 0, bottom: 0 }}
          />
          <div
            className="crop-mask"
            style={{ top: `${crop.y}%`, left: 0, width: `${crop.x}%`, height: `${crop.height}%` }}
          />
          <div
            className="crop-mask"
            style={{
              top: `${crop.y}%`,
              left: `${crop.x + crop.width}%`,
              right: 0,
              height: `${crop.height}%`,
            }}
          />

          {/* Draggable crop frame */}
          <div
            className="crop-box"
            style={{
              left: `${crop.x}%`,
              top: `${crop.y}%`,
              width: `${crop.width}%`,
              height: `${crop.height}%`,
            }}
            onPointerDown={(e) => startDrag('move', e)}
          >
            <span className="crop-handle nw" onPointerDown={(e) => startDrag('nw', e)} />
            <span className="crop-handle ne" onPointerDown={(e) => startDrag('ne', e)} />
            <span className="crop-handle sw" onPointerDown={(e) => startDrag('sw', e)} />
            <span className="crop-handle se" onPointerDown={(e) => startDrag('se', e)} />
          </div>
        </div>
      </div>

      <div className="cropper-actions">
        <button
          type="button"
          className="btn-outline"
          onClick={() => setCrop({ x: 10, y: 15, width: 80, height: 70 })}
        >
          <RotateCcw size={14} />
          Reset
        </button>
        <div className="cropper-right-actions">
          <button type="button" className="btn-outline" onClick={onCancel}>
            <X size={14} />
            Cancel
          </button>
          <button type="button" className="btn-solve btn-compact" onClick={handleApply}>
            <Check size={15} />
            Apply Crop
          </button>
        </div>
      </div>
    </div>
  );
}
