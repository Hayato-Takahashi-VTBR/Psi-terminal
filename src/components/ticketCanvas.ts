export interface TicketRenderData {
  passengerName: string;
  ticketId: string;
  carriage: string;
  seat: string;
  imageUrl: string | null;
  fallbackImageUrls?: string[];
  imageFit: 'cover' | 'contain';
  issuedDate: string;
}

const drawTridentOnCanvas = (
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  size: number,
  color: string
) => {
  ctx.save();
  ctx.translate(x, y);
  const scale = size / 64;
  ctx.scale(scale, scale);
  ctx.fillStyle = color;

  const center = new Path2D('M32 4L37 14H33.8V56H30.2V14H27L32 4Z');
  const left = new Path2D(
    'M14 10L19 20H15.8V28C15.8 33.4 20.6 36.8 30.2 37.2V40.8C18.4 40.3 12.2 35.6 12.2 28V20H9L14 10Z'
  );
  const right = new Path2D(
    'M50 10L45 20H48.2V28C48.2 33.4 43.4 36.8 33.8 37.2V40.8C45.6 40.3 51.8 35.6 51.8 28V20H55L50 10Z'
  );
  const pommel = new Path2D('M32 61L28.5 55H35.5L32 61Z');

  ctx.fill(center);
  ctx.fill(left);
  ctx.fill(right);
  ctx.fillRect(26, 42, 12, 3);
  ctx.fill(pommel);
  ctx.restore();
};

const loadImageCors = (url: string): Promise<HTMLImageElement> =>
  new Promise((resolve, reject) => {
    const img = new Image();
    if (!url.startsWith('data:') && !url.startsWith('blob:')) {
      img.crossOrigin = 'anonymous';
    }
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error(`Failed to load image: ${url}`));
    img.src = url;
  });

const tryLoadImageWithFallbacks = async (
  primaryUrl: string | null,
  fallbacks: string[] = []
): Promise<HTMLImageElement | null> => {
  const candidates = [primaryUrl, ...fallbacks].filter(Boolean) as string[];
  for (const url of candidates) {
    try {
      return await loadImageCors(url);
    } catch {
      // try next fallback
    }
  }
  return null;
};

const drawDeterministicBarcode = (
  ctx: CanvasRenderingContext2D,
  seed: string,
  x: number,
  y: number,
  width: number,
  height: number,
  color: string
) => {
  let hash = 2166136261;
  for (let i = 0; i < seed.length; i++) {
    hash ^= seed.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  ctx.save();
  ctx.fillStyle = color;
  let cx = x;
  let step = 0;
  while (cx < x + width - 3) {
    hash ^= hash << 13;
    hash ^= hash >>> 17;
    hash ^= hash << 5;
    const val = Math.abs(hash);
    const barW = step % 7 === 0 ? 4 : (val % 3) + 2;
    const gap = (val % 2) + 2;
    if (cx + barW <= x + width) {
      ctx.fillRect(cx, y, barW, height);
    }
    cx += barW + gap;
    step++;
  }
  ctx.restore();
};

const drawTicketPath = (
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  stubX: number,
  cornerRadius: number,
  notchRadius: number
) => {
  ctx.beginPath();
  ctx.moveTo(cornerRadius, 0);
  ctx.lineTo(stubX - notchRadius, 0);
  ctx.arc(stubX, 0, notchRadius, Math.PI, 0, true);
  ctx.lineTo(w - cornerRadius, 0);
  ctx.quadraticCurveTo(w, 0, w, cornerRadius);
  ctx.lineTo(w, h / 2 - notchRadius);
  ctx.arc(w, h / 2, notchRadius, -Math.PI / 2, Math.PI / 2, true);
  ctx.lineTo(w, h - cornerRadius);
  ctx.quadraticCurveTo(w, h, w - cornerRadius, h);
  ctx.lineTo(stubX + notchRadius, h);
  ctx.arc(stubX, h, notchRadius, 0, Math.PI, true);
  ctx.lineTo(cornerRadius, h);
  ctx.quadraticCurveTo(0, h, 0, h - cornerRadius);
  ctx.lineTo(0, h / 2 + notchRadius);
  ctx.arc(0, h / 2, notchRadius, Math.PI / 2, -Math.PI / 2, true);
  ctx.lineTo(0, cornerRadius);
  ctx.quadraticCurveTo(0, 0, cornerRadius, 0);
  ctx.closePath();
};

export const generateGoldenTicketPng = async (data: TicketRenderData): Promise<string> => {
  if (document.fonts?.ready) {
    try {
      await document.fonts.ready;
    } catch {
      // proceed with loaded fallback fonts
    }
  }

  const W = 1400;
  const H = 620;
  const stubX = 1040;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Não foi possível inicializar o canvas para gerar o bilhete.');
  }

  // Outer transparent padding for subtle drop shadow
  const pad = 28;
  const tW = W - pad * 2;
  const tH = H - pad * 2;
  const innerStubX = stubX - pad;

  ctx.save();
  ctx.translate(pad, pad);

  // Subtle shadow behind ticket
  ctx.save();
  ctx.shadowColor = 'rgba(0, 0, 0, 0.72)';
  ctx.shadowBlur = 24;
  ctx.shadowOffsetY = 10;
  drawTicketPath(ctx, tW, tH, innerStubX, 20, 26);
  ctx.fillStyle = '#b98b2c';
  ctx.fill();
  ctx.restore();

  // Clip to ticket silhouette
  drawTicketPath(ctx, tW, tH, innerStubX, 20, 26);
  ctx.save();
  ctx.clip();

  // Rich brushed gold gradient
  const grad = ctx.createLinearGradient(0, 0, tW, tH);
  grad.addColorStop(0, '#6e4d12');
  grad.addColorStop(0.18, '#c7952b');
  grad.addColorStop(0.38, '#faea9e');
  grad.addColorStop(0.55, '#d4a135');
  grad.addColorStop(0.75, '#8c6116');
  grad.addColorStop(0.92, '#edd072');
  grad.addColorStop(1, '#684710');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, tW, tH);

  // Subtle diagonal metallic sheen lines
  ctx.strokeStyle = 'rgba(255, 245, 200, 0.08)';
  ctx.lineWidth = 2;
  for (let i = -tH; i < tW + tH; i += 10) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i - tH * 0.7, tH);
    ctx.stroke();
  }

  // Dark moody vignette around edges for macabre luxury feel
  const vignette = ctx.createRadialGradient(tW * 0.44, tH * 0.5, 160, tW * 0.5, tH * 0.5, tW * 0.68);
  vignette.addColorStop(0, 'rgba(255, 245, 200, 0.14)');
  vignette.addColorStop(0.7, 'rgba(30, 18, 4, 0.12)');
  vignette.addColorStop(1, 'rgba(18, 10, 2, 0.48)');
  ctx.fillStyle = vignette;
  ctx.fillRect(0, 0, tW, tH);

  // Dark antique frame lines
  ctx.strokeStyle = '#241704';
  ctx.lineWidth = 4;
  ctx.strokeRect(22, 22, innerStubX - 44, tH - 44);
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = 'rgba(36, 23, 4, 0.65)';
  ctx.strokeRect(30, 30, innerStubX - 60, tH - 60);

  // Faint watermark trident behind main section
  ctx.save();
  ctx.globalAlpha = 0.07;
  drawTridentOnCanvas(ctx, 515, 105, 360, '#1a1103');
  ctx.restore();

  // Faint cryptic 3301 watermark near bottom center of ticket
  ctx.save();
  ctx.fillStyle = 'rgba(36, 23, 4, 0.09)';
  ctx.font = '700 18px "JetBrains Mono", monospace';
  ctx.textAlign = 'center';
  ctx.fillText('3301', innerStubX - 75, tH - 42);
  ctx.restore();

  // Top Header Strip inside Main Pass
  ctx.fillStyle = '#1b1205';
  ctx.fillRect(30, 30, innerStubX - 60, 74);

  drawTridentOnCanvas(ctx, 52, 41, 52, '#f3d77c');

  ctx.fillStyle = '#f8e394';
  ctx.font = '900 40px "Cinzel", Georgia, serif';
  ctx.textAlign = 'left';
  ctx.fillText('PSI', 118, 81);

  ctx.fillStyle = 'rgba(248, 227, 148, 0.65)';
  ctx.font = '600 14px "JetBrains Mono", monospace';
  ctx.fillText('EXPRESSO NOTURNO', 216, 65);
  ctx.fillStyle = 'rgba(248, 227, 148, 0.48)';
  ctx.font = '400 12px "JetBrains Mono", monospace';
  ctx.fillText('PASSAGEM ÚNICA // SEM RETORNO', 216, 85);

  ctx.textAlign = 'right';
  ctx.fillStyle = '#f3d77c';
  ctx.font = '700 15px "JetBrains Mono", monospace';
  ctx.fillText(`Nº ${data.ticketId}`, innerStubX - 50, 73);

  // Portrait Box on left
  const boxX = 56;
  const boxY = 138;
  const boxW = 240;
  const boxH = 290;

  ctx.fillStyle = '#140e04';
  ctx.fillRect(boxX, boxY, boxW, boxH);
  ctx.strokeStyle = '#241704';
  ctx.lineWidth = 4;
  ctx.strokeRect(boxX - 4, boxY - 4, boxW + 8, boxH + 8);
  ctx.strokeStyle = 'rgba(248, 227, 148, 0.45)';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(boxX + 4, boxY + 4, boxW - 8, boxH - 8);

  const img = await tryLoadImageWithFallbacks(data.imageUrl, data.fallbackImageUrls);
  if (img) {
    ctx.save();
    ctx.beginPath();
    ctx.rect(boxX + 6, boxY + 6, boxW - 12, boxH - 12);
    ctx.clip();

    const targetW = boxW - 12;
    const targetH = boxH - 12;
    const imgRatio = img.width / img.height;
    const boxRatio = targetW / targetH;
    let drawW = targetW;
    let drawH = targetH;
    let offsetX = boxX + 6;
    let offsetY = boxY + 6;

    if (data.imageFit === 'contain') {
      ctx.imageSmoothingEnabled = false;
      if (imgRatio > boxRatio) {
        drawH = targetW / imgRatio;
        offsetY += (targetH - drawH) / 2;
      } else {
        drawW = targetH * imgRatio;
        offsetX += (targetW - drawW) / 2;
      }
    } else {
      if (imgRatio > boxRatio) {
        drawW = targetH * imgRatio;
        offsetX -= (drawW - targetW) / 2;
      } else {
        drawH = targetW / imgRatio;
        offsetY -= (drawH - targetH) / 2;
      }
    }

    ctx.drawImage(img, offsetX, offsetY, drawW, drawH);

    // Subtle dark moody inner vignette over portrait
    const pv = ctx.createRadialGradient(
      boxX + boxW / 2,
      boxY + boxH / 2,
      60,
      boxX + boxW / 2,
      boxY + boxH / 2,
      190
    );
    pv.addColorStop(0, 'rgba(0,0,0,0)');
    pv.addColorStop(1, 'rgba(14,8,2,0.48)');
    ctx.fillStyle = pv;
    ctx.fillRect(boxX + 6, boxY + 6, targetW, targetH);
    ctx.restore();
  } else {
    drawTridentOnCanvas(ctx, boxX + 70, boxY + 85, 100, 'rgba(243,215,124,0.35)');
  }

  // Label under portrait
  ctx.fillStyle = '#241704';
  ctx.font = '700 11px "JetBrains Mono", monospace';
  ctx.textAlign = 'center';
  ctx.fillText('IDENTIDADE VERIFICADA', boxX + boxW / 2, boxY + boxH + 26);

  // Right details inside main pass
  const colX = 338;

  // Origin -> Destination
  ctx.textAlign = 'left';
  ctx.fillStyle = 'rgba(36, 23, 4, 0.72)';
  ctx.font = '700 13px "JetBrains Mono", monospace';
  ctx.fillText('ORIGEM', colX, 162);
  ctx.fillStyle = '#1b1205';
  ctx.font = '700 22px "Cinzel", Georgia, serif';
  ctx.fillText('ESTAÇÃO ZERO', colX, 192);

  // Arrow line
  ctx.strokeStyle = '#241704';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(colX, 212);
  ctx.lineTo(colX + 585, 212);
  ctx.stroke();

  // Destination ÉDEN
  ctx.fillStyle = 'rgba(36, 23, 4, 0.75)';
  ctx.font = '700 13px "JetBrains Mono", monospace';
  ctx.fillText('DESTINO FINAL', colX, 244);

  ctx.fillStyle = '#140c02';
  ctx.font = '900 76px "Cinzel", Georgia, serif';
  ctx.fillText('ÉDEN', colX - 2, 314);

  // Subtle dark horizontal divider
  ctx.strokeStyle = 'rgba(36, 23, 4, 0.45)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(colX, 342);
  ctx.lineTo(colX + 585, 342);
  ctx.stroke();

  // Passenger
  ctx.fillStyle = 'rgba(36, 23, 4, 0.72)';
  ctx.font = '700 12px "JetBrains Mono", monospace';
  ctx.fillText('PASSAGEIRO', colX, 370);
  ctx.fillStyle = '#160e03';
  ctx.font = '800 30px "JetBrains Mono", monospace';
  ctx.fillText(data.passengerName, colX, 404);

  // Grid info row: Carriage / Seat / Departure
  const metaY = 448;
  ctx.fillStyle = 'rgba(36, 23, 4, 0.7)';
  ctx.font = '700 12px "JetBrains Mono", monospace';
  ctx.fillText('VAGÃO', colX, metaY);
  ctx.fillText('ASSENTO', colX + 165, metaY);
  ctx.fillText('EMBARQUE', colX + 335, metaY);

  ctx.fillStyle = '#140c02';
  ctx.font = '800 28px "JetBrains Mono", monospace';
  ctx.fillText(data.carriage, colX, metaY + 34);
  ctx.fillText(data.seat, colX + 165, metaY + 34);
  ctx.fillText('03:01', colX + 335, metaY + 34);

  // Footer warning note
  ctx.fillStyle = 'rgba(36, 23, 4, 0.78)';
  ctx.font = '600 11px "JetBrains Mono", monospace';
  ctx.fillText(`EMISSÃO: ${data.issuedDate}  •  ESTE BILHETE NÃO ADMITE REEMBOLSO OU RETORNO.`, colX, 514);

  // Perforation vertical dashed line
  ctx.save();
  ctx.setLineDash([10, 10]);
  ctx.strokeStyle = 'rgba(26, 16, 3, 0.75)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(innerStubX, 32);
  ctx.lineTo(innerStubX, tH - 32);
  ctx.stroke();
  ctx.restore();

  // Right Stub
  const stubW = tW - innerStubX;
  const stubCenterX = innerStubX + stubW / 2;

  ctx.strokeStyle = '#241704';
  ctx.lineWidth = 2;
  ctx.strokeRect(innerStubX + 20, 26, stubW - 44, tH - 52);

  drawTridentOnCanvas(ctx, stubCenterX - 28, 46, 56, '#1a1103');

  ctx.textAlign = 'center';
  ctx.fillStyle = '#140c02';
  ctx.font = '900 26px "Cinzel", Georgia, serif';
  ctx.fillText('PSI', stubCenterX, 134);

  ctx.fillStyle = 'rgba(36, 23, 4, 0.78)';
  ctx.font = '700 11px "JetBrains Mono", monospace';
  ctx.fillText('DESTINO', stubCenterX, 178);
  ctx.fillStyle = '#140c02';
  ctx.font = '900 32px "Cinzel", Georgia, serif';
  ctx.fillText('ÉDEN', stubCenterX, 214);

  ctx.strokeStyle = 'rgba(36, 23, 4, 0.4)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(innerStubX + 46, 236);
  ctx.lineTo(tW - 46, 236);
  ctx.stroke();

  ctx.fillStyle = 'rgba(36, 23, 4, 0.78)';
  ctx.font = '700 11px "JetBrains Mono", monospace';
  ctx.fillText('VAGÃO / ASSENTO', stubCenterX, 268);
  ctx.fillStyle = '#140c02';
  ctx.font = '800 22px "JetBrains Mono", monospace';
  ctx.fillText(`${data.carriage} • ${data.seat}`, stubCenterX, 298);

  ctx.fillStyle = 'rgba(36, 23, 4, 0.78)';
  ctx.font = '700 11px "JetBrains Mono", monospace';
  ctx.fillText('BILHETE', stubCenterX, 342);
  ctx.fillStyle = '#140c02';
  ctx.font = '700 15px "JetBrains Mono", monospace';
  ctx.fillText(data.ticketId, stubCenterX, 366);

  // Barcode on stub
  drawDeterministicBarcode(
    ctx,
    `${data.ticketId}-${data.passengerName}-${data.seat}`,
    innerStubX + 46,
    404,
    stubW - 92,
    82,
    '#140c02'
  );

  ctx.fillStyle = 'rgba(36, 23, 4, 0.72)';
  ctx.font = '700 10px "JetBrains Mono", monospace';
  ctx.fillText('SOMENTE IDA // 03:01', stubCenterX, 508);

  ctx.restore(); // end clip

  // Outer dark hairline edge around whole ticket
  drawTicketPath(ctx, tW, tH, innerStubX, 20, 26);
  ctx.strokeStyle = '#332006';
  ctx.lineWidth = 3;
  ctx.stroke();

  ctx.restore(); // end pad translate

  return canvas.toDataURL('image/png');
};
