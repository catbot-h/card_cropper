(function(){
  const dropzone = document.getElementById('dropzone');
  const fileInput = document.getElementById('fileInput');
  const editorSection = document.getElementById('editorSection');
  const resultSection = document.getElementById('resultSection');
  const stageOuter = document.getElementById('stageOuter');
  const previewImg = document.getElementById('previewImg');
  const overlay = document.getElementById('overlay');
  const coordsRow = document.getElementById('coordsRow');
  const statusEl = document.getElementById('status');
  const snapAspectEl = document.getElementById('snapAspect');
  const aspectInputEl = document.getElementById('aspectInput');
  const widthInputEl = document.getElementById('widthInput');
  const roundCornersEl = document.getElementById('roundCorners');
  const radiusInputEl = document.getElementById('radiusInput');
  const resetBtn = document.getElementById('resetBtn');
  const flattenBtn = document.getElementById('flattenBtn');
  const backBtn = document.getElementById('backBtn');
  const outputCanvas = document.getElementById('outputCanvas');
  const downloadLink = document.getElementById('downloadLink');

  const LABELS = ['TL','TR','BR','BL'];
  const COLORS = ['#2E5090','#2E5090','#2E5090','#2E5090'];

  let naturalW = 0, naturalH = 0;
  let displayW = 0, displayH = 0;
  let scale = 1;
  let points = [];
  let sourceCanvas = null;
  let sourceCtx = null;
  let sourceData = null;
  let dragIndex = -1;

  function setStatus(msg, isErr){
    statusEl.textContent = msg || '';
    statusEl.className = 'status' + (isErr ? ' err' : '');
  }

  dropzone.addEventListener('click', () => fileInput.click());
  dropzone.addEventListener('dragover', e => { e.preventDefault(); dropzone.classList.add('drag'); });
  dropzone.addEventListener('dragleave', () => dropzone.classList.remove('drag'));
  dropzone.addEventListener('drop', e => {
    e.preventDefault();
    dropzone.classList.remove('drag');
    if (e.dataTransfer.files && e.dataTransfer.files[0]) loadFile(e.dataTransfer.files[0]);
  });
  fileInput.addEventListener('change', e => {
    if (e.target.files && e.target.files[0]) loadFile(e.target.files[0]);
  });

  function loadFile(file){
    if (!file.type.startsWith('image/')){
      setStatus('That file does not look like an image.', true);
      return;
    }
    const reader = new FileReader();
    reader.onload = e => {
      const img = new Image();
      img.onload = () => initImage(img);
      img.onerror = () => setStatus('Could not read that image.', true);
      img.src = e.target.result;
    };
    reader.readAsDataURL(file);
  }

  function initImage(img){
    naturalW = img.naturalWidth;
    naturalH = img.naturalHeight;

    const maxDisplay = Math.min(680, window.innerWidth - 64);
    scale = naturalW > maxDisplay ? maxDisplay / naturalW : 1;
    displayW = Math.round(naturalW * scale);
    displayH = Math.round(naturalH * scale);

    previewImg.src = img.src;
    previewImg.style.width = displayW + 'px';
    previewImg.style.height = displayH + 'px';
    stageOuter.style.width = displayW + 'px';
    stageOuter.style.height = displayH + 'px';
    overlay.setAttribute('width', displayW);
    overlay.setAttribute('height', displayH);
    overlay.setAttribute('viewBox', `0 0 ${displayW} ${displayH}`);

    const capW = Math.min(naturalW, 3200);
    const capScale = capW / naturalW;
    sourceCanvas = document.createElement('canvas');
    sourceCanvas.width = Math.round(naturalW * capScale);
    sourceCanvas.height = Math.round(naturalH * capScale);
    sourceCtx = sourceCanvas.getContext('2d');
    sourceCtx.imageSmoothingEnabled = true;
    sourceCtx.imageSmoothingQuality = 'high';
    sourceCtx.drawImage(img, 0, 0, sourceCanvas.width, sourceCanvas.height);
    sourceData = sourceCtx.getImageData(0, 0, sourceCanvas.width, sourceCanvas.height);

    resetPoints();
    editorSection.classList.add('visible');
    resultSection.classList.remove('visible');
    setStatus('');
  }

  function resetPoints(){
    const inX = displayW * 0.15, inY = displayH * 0.15;
    points = [
      {x: inX,            y: inY},
      {x: displayW - inX, y: inY},
      {x: displayW - inX, y: displayH - inY},
      {x: inX,            y: displayH - inY},
    ];
    drawOverlay();
  }

  function drawOverlay(){
    const pts = points.map(p => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');
    let svg = `<polygon points="${pts}" fill="rgba(46,80,144,0.10)" stroke="#2E5090" stroke-width="2"/>`;
    points.forEach((p, i) => {
      svg += `
        <g class="handle" data-idx="${i}">
          <circle cx="${p.x}" cy="${p.y}" r="14" fill="rgba(46,80,144,0.15)"></circle>
          <circle cx="${p.x}" cy="${p.y}" r="6" fill="#2E5090" stroke="#fff" stroke-width="2"></circle>
          <text x="${p.x}" y="${p.y - 18}" text-anchor="middle" font-family="ui-monospace,monospace" font-size="10" font-weight="600" fill="#1B3766">${LABELS[i]}</text>
        </g>`;
    });
    overlay.innerHTML = svg;
    attachHandleEvents();
    updateCoordsRow();
  }

  function attachHandleEvents(){
    overlay.querySelectorAll('.handle').forEach(g => {
      g.addEventListener('pointerdown', onPointerDown);
    });
  }

  function onPointerDown(e){
    dragIndex = parseInt(e.currentTarget.getAttribute('data-idx'), 10);
    e.currentTarget.setPointerCapture(e.pointerId);
    e.preventDefault();
  }

  overlay.addEventListener('pointermove', e => {
    if (dragIndex < 0) return;
    const rect = overlay.getBoundingClientRect();
    let x = (e.clientX - rect.left) * (displayW / rect.width);
    let y = (e.clientY - rect.top) * (displayH / rect.height);
    x = Math.max(0, Math.min(displayW, x));
    y = Math.max(0, Math.min(displayH, y));
    points[dragIndex] = {x, y};
    drawOverlay();
  });
  ['pointerup','pointercancel','pointerleave'].forEach(evt => {
    overlay.addEventListener(evt, () => { dragIndex = -1; });
  });

  function updateCoordsRow(){
    coordsRow.innerHTML = points.map((p, i) => {
      const nx = Math.round(p.x / scale);
      const ny = Math.round(p.y / scale);
      return `<div><b>${LABELS[i]}</b>${nx}, ${ny}px</div>`;
    }).join('');
  }

  resetBtn.addEventListener('click', resetPoints);

  function squareToQuad(pts){
    const [p0, p1, p2, p3] = pts;
    const dx1 = p1.x - p2.x, dx2 = p3.x - p2.x, dx3 = p0.x - p1.x + p2.x - p3.x;
    const dy1 = p1.y - p2.y, dy2 = p3.y - p2.y, dy3 = p0.y - p1.y + p2.y - p3.y;

    let a,b,c,d,e,f,g,h;
    if (Math.abs(dx3) < 1e-9 && Math.abs(dy3) < 1e-9){
      a = p1.x - p0.x; b = p2.x - p1.x; c = p0.x;
      d = p1.y - p0.y; e = p2.y - p1.y; f = p0.y;
      g = 0; h = 0;
    } else {
      const denom = dx1*dy2 - dx2*dy1;
      g = (dx3*dy2 - dx2*dy3) / denom;
      h = (dx1*dy3 - dx3*dy1) / denom;
      a = p1.x - p0.x + g*p1.x;
      b = p3.x - p0.x + h*p3.x;
      c = p0.x;
      d = p1.y - p0.y + g*p1.y;
      e = p3.y - p0.y + h*p3.y;
      f = p0.y;
    }
    return function(u, v){
      const w = g*u + h*v + 1;
      return [ (a*u + b*v + c) / w, (d*u + e*v + f) / w ];
    };
  }

  function sampleBilinear(data, sw, sh, x, y){
    x = Math.max(0, Math.min(sw - 1.001, x));
    y = Math.max(0, Math.min(sh - 1.001, y));
    const x0 = Math.floor(x), y0 = Math.floor(y);
    const x1 = x0 + 1, y1 = y0 + 1;
    const fx = x - x0, fy = y - y0;
    const idx = (xx, yy) => (yy * sw + xx) * 4;
    const out = [0,0,0,0];
    for (let c = 0; c < 4; c++){
      const v00 = data[idx(x0,y0)+c], v10 = data[idx(x1,y0)+c];
      const v01 = data[idx(x0,y1)+c], v11 = data[idx(x1,y1)+c];
      const top = v00 + (v10 - v00) * fx;
      const bot = v01 + (v11 - v01) * fx;
      out[c] = top + (bot - top) * fy;
    }
    return out;
  }

  flattenBtn.addEventListener('click', () => {
    setStatus('Flattening…');
    flattenBtn.disabled = true;
    setTimeout(runFlatten, 10);
  });

  function runFlatten(){
    try {
      const capScale = sourceCanvas.width / naturalW;
      const srcPts = points.map(p => ({
        x: (p.x / scale) * capScale,
        y: (p.y / scale) * capScale,
      }));

      const wA = Math.hypot(srcPts[2].x - srcPts[3].x, srcPts[2].y - srcPts[3].y);
      const wB = Math.hypot(srcPts[1].x - srcPts[0].x, srcPts[1].y - srcPts[0].y);
      let outW = Math.round(Math.max(wA, wB));
      const hA = Math.hypot(srcPts[1].x - srcPts[2].x, srcPts[1].y - srcPts[2].y);
      const hB = Math.hypot(srcPts[0].x - srcPts[3].x, srcPts[0].y - srcPts[3].y);
      let outH = Math.round(Math.max(hA, hB));

      if (snapAspectEl.checked){
        const ratio = parseFloat(aspectInputEl.value) || 1.586;
        if (outW >= outH) outH = Math.round(outW / ratio);
        else outW = Math.round(outH / ratio);
      }

      const targetWidth = parseInt(widthInputEl.value, 10);
      if (targetWidth && targetWidth > 0){
        const s = targetWidth / outW;
        outW = targetWidth;
        outH = Math.round(outH * s);
      }

      outW = Math.max(1, Math.min(outW, 4000));
      outH = Math.max(1, Math.min(outH, 4000));

      const mapFn = squareToQuad(srcPts);
      outputCanvas.width = outW;
      outputCanvas.height = outH;
      const outCtx = outputCanvas.getContext('2d');
      const outImg = outCtx.createImageData(outW, outH);
      const sw = sourceCanvas.width, sh = sourceCanvas.height;
      const data = sourceData.data;
      const out = outImg.data;

      const radiusPct = roundCornersEl.checked ? (parseFloat(radiusInputEl.value) || 0) : 0;
      const radius = (radiusPct / 100) * Math.min(outW, outH);

      function cornerAlpha(px, py){
        if (radius <= 0) return 255;
        let cx = null, cy = null;
        if (px < radius && py < radius){ cx = radius; cy = radius; }
        else if (px > outW - radius && py < radius){ cx = outW - radius; cy = radius; }
        else if (px < radius && py > outH - radius){ cx = radius; cy = outH - radius; }
        else if (px > outW - radius && py > outH - radius){ cx = outW - radius; cy = outH - radius; }
        else return 255;
        const dist = Math.hypot(px - cx, py - cy);
        const a = (radius + 0.5 - dist);
        return Math.max(0, Math.min(255, a * 255));
      }

      for (let j = 0; j < outH; j++){
        const v = (j + 0.5) / outH;
        for (let i = 0; i < outW; i++){
          const u = (i + 0.5) / outW;
          const [sx, sy] = mapFn(u, v);
          const px = sampleBilinear(data, sw, sh, sx, sy);
          const o = (j * outW + i) * 4;
          out[o] = px[0]; out[o+1] = px[1]; out[o+2] = px[2];
          out[o+3] = radius > 0 ? cornerAlpha(i + 0.5, j + 0.5) : 255;
        }
      }
      outCtx.putImageData(outImg, 0, 0);

      outputCanvas.toBlob(blob => {
        const url = URL.createObjectURL(blob);
        downloadLink.href = url;
      }, 'image/png');

      editorSection.classList.remove('visible');
      resultSection.classList.add('visible');
      setStatus('');
    } catch(err){
      setStatus('Something went wrong flattening the image: ' + err.message, true);
    } finally {
      flattenBtn.disabled = false;
    }
  }

  backBtn.addEventListener('click', () => {
    resultSection.classList.remove('visible');
    editorSection.classList.add('visible');
  });
})();
