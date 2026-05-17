"use client";

import { useEffect, useRef, useCallback, useState } from "react";
import Select from "react-select";
import {
  Candle,
  RawCandle,
  CandleApiResponse,
  MouseState,
  CoinTicker,
} from "./types";
import {
  API_BASE_URL,
  DEFAULT_SYMBOL,
  TICKER_API_URL,
  RESOLUTION,
  FETCH_COUNT,
  LAYOUT,
  CANDLE,
  COLORS,
  PRELOAD_THRESHOLD,
  ZOOM_FACTOR,
  MA_PERIODS,
} from "./constants";

// ─── 유틸 함수 ────────────────────────────────────────────────────────────────

/**
 * 가격 범위와 차트 높이를 받아 "nice" 그리드 가격 레벨 배열을 반환합니다.
 * - minPixelGap: 그리드 라인 간 최소 픽셀 간격 (기본 40px)
 * - 1, 2, 2.5, 5 × 10^n 단위로 자동 선택 → 스케일 변경 시 자연스럽게 재계산
 */
function calcNiceGridLevels(
  priceMin: number,
  priceMax: number,
  chartHeightPx: number,
  minPixelGap = 40,
): number[] {
  const range = priceMax - priceMin;
  if (range <= 0 || chartHeightPx <= 0) return [];

  // 최대 허용 그리드 수 = 차트 높이 / 최소 픽셀 간격
  const maxLines = Math.floor(chartHeightPx / minPixelGap);
  if (maxLines < 1) return [];

  // raw 간격 후보
  const rawStep = range / maxLines;

  // 10의 거듭제곱 기준 정규화
  const magnitude = Math.pow(10, Math.floor(Math.log10(rawStep)));
  const normalized = rawStep / magnitude;

  // nice 배수 선택: 1, 2, 2.5, 5, 10
  let niceStep: number;
  if (normalized <= 1) niceStep = 1 * magnitude;
  else if (normalized <= 2) niceStep = 2 * magnitude;
  else if (normalized <= 2.5) niceStep = 2.5 * magnitude;
  else if (normalized <= 5) niceStep = 5 * magnitude;
  else niceStep = 10 * magnitude;

  // 첫 번째 레벨: priceMin 이상의 niceStep 배수
  const firstLevel = Math.ceil(priceMin / niceStep) * niceStep;

  const levels: number[] = [];
  for (
    let level = firstLevel;
    level <= priceMax + niceStep * 0.001;
    level += niceStep
  ) {
    // 부동소수점 오차 보정
    const rounded = Math.round(level / niceStep) * niceStep;
    if (
      rounded >= priceMin - niceStep * 0.001 &&
      rounded <= priceMax + niceStep * 0.001
    ) {
      levels.push(rounded);
    }
  }

  return levels;
}

function parseCandles(raw: RawCandle[]): Candle[] {
  return raw.map((r) => ({
    t: r.t,
    o: parseFloat(r.o),
    h: parseFloat(r.h),
    l: parseFloat(r.l),
    c: parseFloat(r.c),
    v: parseFloat(r.v),
  }));
}

async function fetchCandles(
  symbol: string,
  from: number,
  to: number,
): Promise<Candle[]> {
  const url =
    `${API_BASE_URL}?symbol=${symbol}&resolution=${RESOLUTION}` +
    `&from=${from}&to=${to}&first=true&count=${FETCH_COUNT}`;
  const res = await fetch(url);
  if (!res.ok) throw new Error(`API 오류: ${res.status}`);
  const json: CandleApiResponse = await res.json();
  if (!json.success) throw new Error("API 응답 실패");
  return parseCandles(json.data);
}

async function fetchTickers(): Promise<CoinTicker[]> {
  const res = await fetch(TICKER_API_URL);
  if (!res.ok) throw new Error(`티커 API 오류: ${res.status}`);
  const json = await res.json();
  if (!json.success) throw new Error("티커 API 응답 실패");
  const data = json.data;
  return Object.entries(data).map(([symbol, ticker]) => ({
    symbol,
    ...(ticker as Omit<CoinTicker, "symbol">),
  }));
}

// X축 라벨용 시간 포맷 (시:분만 표시)
function formatTime(ts: number): string {
  const d = new Date(ts);
  const hh = String(d.getHours()).padStart(2, "0");
  const min = String(d.getMinutes()).padStart(2, "0");
  return `${hh}:${min}`;
}

// 크로스헤어 라벨용 시간 포맷 (전체 날짜/시간 표시)
function formatTimeDetailed(ts: number): string {
  const d = new Date(ts);
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  const hh = String(d.getHours()).padStart(2, "0");
  const min = String(d.getMinutes()).padStart(2, "0");
  return `${yyyy}-${mm}-${dd} ${hh}:${min}`;
}

function formatPrice(price: number): string {
  return price.toLocaleString("ko-KR");
}

function formatVolume(vol: number): string {
  if (vol >= 1_000_000) return (vol / 1_000_000).toFixed(1) + "M";
  if (vol >= 1_000) return (vol / 1_000).toFixed(1) + "K";
  return vol.toFixed(0);
}

/**
 * 단순 이동평균(SMA) 계산
 * @param candles 전체 캔들 데이터
 * @param period 이동평균 기간
 * @returns 각 인덱스별 이동평균 값 (기간 미달 시 null)
 *
 * 트레이딩뷰 방식: i번째 캔들의 MA는 [i-period+1 ~ i] 범위의 종가 평균
 */
function calculateSMA(candles: Candle[], period: number): (number | null)[] {
  const result: (number | null)[] = [];
  for (let i = 0; i < candles.length; i++) {
    if (i < period - 1) {
      // 기간이 부족하면 null
      result.push(null);
    } else {
      // i번째 캔들을 포함한 과거 period개의 종가 평균
      let sum = 0;
      for (let j = i - period + 1; j <= i; j++) {
        sum += candles[j].c;
      }
      result.push(sum / period);
    }
  }
  return result;
}

// ─── 컴포넌트 ─────────────────────────────────────────────────────────────────

export default function ChartPage() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  // 차트 핵심 상태 (ref - 렌더링 루프에서 직접 접근)
  const candlesRef = useRef<Candle[]>([]);
  const offsetIndexRef = useRef<number>(0);
  const candleWidthRef = useRef<number>(CANDLE.defaultWidth);
  const mouseRef = useRef<MouseState>({
    x: -1,
    y: -1,
    isDown: false,
    dragStartX: 0,
    dragStartIndex: 0,
  });
  const animFrameRef = useRef<number>(0);
  const isInitializedRef = useRef<boolean>(false);

  // ── 거래량 패널 높이 (드래그로 조절 가능) ──
  const volumeHeightRef = useRef<number>(LAYOUT.volumeHeight);
  // 거래량 구분선 드래그 상태
  const volumeSplitterDragRef = useRef<{
    isDown: boolean;
    startY: number;
    startHeight: number;
  }>({ isDown: false, startY: 0, startHeight: LAYOUT.volumeHeight });

  // ── Y축 스케일 ref ──
  // 1.0 = 자동 스케일, > 1 = 확대(범위 좁힘), < 1 = 축소(범위 넓힘)
  const priceScaleRef = useRef<number>(1.0);
  // Y축 드래그 상태
  const yAxisDragRef = useRef<{
    isDown: boolean;
    startY: number;
    startScale: number;
  }>({ isDown: false, startY: 0, startScale: 1.0 });

  // ── 데이터 로드 제어 ref ──
  // 현재 로드 중인 방향: null(idle) | 'older' | 'newer'
  const fetchingDirectionRef = useRef<null | "older" | "newer">(null);
  // 로드된 데이터의 타임스탬프 경계
  const loadedRangeRef = useRef<{ oldestTs: number; newestTs: number } | null>(
    null,
  );
  // 더 이상 과거/미래 데이터가 없음 플래그
  const noMoreOlderRef = useRef<boolean>(false);
  const noMoreNewerRef = useRef<boolean>(false);
  // 마지막으로 요청한 타임스탬프 (같은 범위 재요청 방지)
  const lastRequestedOlderTsRef = useRef<number | null>(null);
  const lastRequestedNewerTsRef = useRef<number | null>(null);

  // UI 상태
  const [chartStatus, setChartStatus] = useState<"loading" | "error" | "ok">(
    "loading",
  );
  const [errorMsg, setErrorMsg] = useState("");
  const [hoveredCandle, setHoveredCandle] = useState<Candle | null>(null);

  // 선택된 심볼 상태
  const [selectedSymbol, setSelectedSymbol] = useState(DEFAULT_SYMBOL);
  const selectedSymbolRef = useRef(DEFAULT_SYMBOL);

  // 코인 목록 상태
  const [tickers, setTickers] = useState<CoinTicker[]>([]);

  // MA 표시 토글 상태 (UI용)
  const [showMA, setShowMA] = useState({
    ma1: true,
    ma2: true,
    ma3: true,
  });

  // MA 표시 토글 상태 (ref - draw 함수에서 최신 값 참조)
  const showMARef = useRef({
    ma1: true,
    ma2: true,
    ma3: true,
  });

  // showMA 변경 시 ref도 동기화
  useEffect(() => {
    showMARef.current = showMA;
  }, [showMA]);

  // selectedSymbol 변경 시 ref도 동기화
  useEffect(() => {
    selectedSymbolRef.current = selectedSymbol;
  }, [selectedSymbol]);

  // ─── 그리기 ───────────────────────────────────────────────────────────────

  const draw = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const dpr = window.devicePixelRatio || 1;
    const W = canvas.width / dpr;
    const H = canvas.height / dpr;
    const candles = candlesRef.current;
    const cw = candleWidthRef.current;
    const gap = CANDLE.gap;
    const step = cw + gap;

    const chartRight = W - LAYOUT.priceAxisWidth;
    const chartBottom = H - LAYOUT.timeAxisHeight;
    const volumeTop = chartBottom - volumeHeightRef.current;
    const candleAreaBottom = volumeTop - LAYOUT.volumeGap;
    const candleAreaTop = LAYOUT.paddingTop;

    // 캔들 영역의 오른쪽 경계 (Y 축 라벨 영역 제외)
    const candleAreaRight = chartRight - CANDLE.defaultWidth;

    // 배경
    ctx.fillStyle = COLORS.background;
    ctx.fillRect(0, 0, W, H);

    if (candles.length === 0) return;

    // 보이는 캔들 범위
    const startIdx = Math.max(0, Math.floor(offsetIndexRef.current));
    const visibleCount = Math.ceil(chartRight / step) + 2;
    const endIdx = Math.min(candles.length - 1, startIdx + visibleCount);
    const visible = candles.slice(startIdx, endIdx + 1);
    if (visible.length === 0) return;

    // 가격 범위 계산 (자동 스케일)
    let priceMin = Infinity;
    let priceMax = -Infinity;
    for (const c of visible) {
      if (c.l < priceMin) priceMin = c.l;
      if (c.h > priceMax) priceMax = c.h;
    }
    const pricePad = (priceMax - priceMin) * 0.06 || 1;
    priceMin -= pricePad;
    priceMax += pricePad;

    // Y축 스케일 적용: 중심가격 기준으로 범위를 priceScaleRef 배율로 조정
    const priceCenter = (priceMax + priceMin) / 2;
    const halfRange = (priceMax - priceMin) / 2 / priceScaleRef.current;
    priceMin = priceCenter - halfRange;
    priceMax = priceCenter + halfRange;
    const priceRange = priceMax - priceMin;

    // 거래량 범위
    let volMax = 0;
    for (const c of visible) {
      if (c.v > volMax) volMax = c.v;
    }

    // 좌표 변환
    const toY = (price: number) =>
      candleAreaTop +
      ((priceMax - price) / priceRange) * (candleAreaBottom - candleAreaTop);
    // 거래량 바 상단 여백 8px
    const volPaddingTop = 8;
    const toVolY = (vol: number) =>
      chartBottom -
      (vol / (volMax || 1)) * (volumeHeightRef.current - volPaddingTop);

    // 소수점 오프셋 보정값
    const subOffset = offsetIndexRef.current - startIdx;

    // ── 동적 수평 그리드 라인 & 가격 축 레이블 ──
    // priceScaleRef 변화에 따라 그리드 간격이 자동으로 재계산됨
    // (촘촘해지다가 minPixelGap 이하가 되면 더 큰 단위로 리셋)
    const gridLevels = calcNiceGridLevels(
      priceMin,
      priceMax,
      candleAreaBottom - candleAreaTop,
      40, // 그리드 라인 간 최소 픽셀 간격
    );

    // 마지막 캔들의 종가 레벨 추가
    const lastCandle = visible[visible.length - 1];
    const lastCloseLevel = lastCandle ? lastCandle.c : priceMin;
    const lastCloseY = toY(lastCloseLevel);

    ctx.strokeStyle = COLORS.gridLine;
    ctx.lineWidth = 1;
    ctx.fillStyle = COLORS.axisText;
    ctx.font = "11px monospace";
    ctx.textAlign = "left";

    for (const level of gridLevels) {
      const y = toY(level);
      if (y < candleAreaTop - 1 || y > candleAreaBottom + 1) continue;

      // 그리드 라인 (캔들 영역까지)
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(candleAreaRight, y);
      ctx.stroke();

      // 가격 레이블 (Y 축 영역)
      ctx.fillText(formatPrice(Math.round(level)), chartRight + 6, y + 4);
    }

    // ── 시간 축 레이블 & 수직 그리드 ──
    const minLabelSpacing = 80;
    const labelEvery = Math.max(1, Math.ceil(minLabelSpacing / step));
    ctx.fillStyle = COLORS.axisText;
    ctx.font = "11px monospace";
    ctx.textAlign = "center";
    for (let i = 0; i < visible.length; i++) {
      if (i % labelEvery !== 0) continue;
      const x = Math.round((i - subOffset) * step + cw / 2);
      if (x < 0 || x > chartRight) continue;
      ctx.fillText(formatTime(visible[i].t), x, chartBottom + 18);
      ctx.strokeStyle = COLORS.gridLine;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(x, candleAreaTop);
      ctx.lineTo(x, candleAreaBottom);
      ctx.stroke();
    }

    // ── 캔들 & 거래량 ──
    for (let i = 0; i < visible.length; i++) {
      const c = visible[i];
      const x = Math.round((i - subOffset) * step);
      if (x + cw < 0 || x > candleAreaRight) continue;

      const isBull = c.c >= c.o;
      const color = isBull ? COLORS.bullCandle : COLORS.bearCandle;
      const volColor = isBull ? COLORS.bullVolume : COLORS.bearVolume;

      const openY = toY(c.o);
      const closeY = toY(c.c);
      const highY = toY(c.h);
      const lowY = toY(c.l);
      const bodyTop = Math.min(openY, closeY);
      const bodyH = Math.max(1, Math.abs(closeY - openY));
      const centerX = Math.round(x + cw / 2);

      // 심지
      ctx.strokeStyle = color;
      ctx.lineWidth = CANDLE.wickWidth;
      ctx.beginPath();
      ctx.moveTo(centerX, highY);
      ctx.lineTo(centerX, lowY);
      ctx.stroke();

      // 몸통
      ctx.fillStyle = color;
      ctx.fillRect(x, bodyTop, cw, bodyH);

      // 거래량 바
      const volY = toVolY(c.v);
      ctx.fillStyle = volColor;
      ctx.fillRect(x, volY, cw, chartBottom - volY);
    }

    // ── 이동평균선 ──
    // 필요한 MA만 계산 (성능 최적화)
    const ma1 = showMARef.current.ma1
      ? calculateSMA(candles, MA_PERIODS.ma1)
      : null;
    const ma2 = showMARef.current.ma2
      ? calculateSMA(candles, MA_PERIODS.ma2)
      : null;
    const ma3 = showMARef.current.ma3
      ? calculateSMA(candles, MA_PERIODS.ma3)
      : null;

    const drawMA = (
      maValues: (number | null)[] | null,
      color: string,
      lineWidth = 1.5,
    ) => {
      if (!maValues) return;

      ctx.strokeStyle = color;
      ctx.lineWidth = lineWidth;
      ctx.beginPath();
      let started = false;

      for (let i = 0; i < visible.length; i++) {
        const globalIdx = startIdx + i;
        const maValue = maValues[globalIdx];
        if (maValue === null) continue;

        const x = Math.round((i - subOffset) * step + cw / 2);
        const y = toY(maValue);

        if (y < candleAreaTop || y > candleAreaBottom) continue;
        if (x < 0 || x > candleAreaRight) continue;

        if (!started) {
          ctx.moveTo(x, y);
          started = true;
        } else {
          ctx.lineTo(x, y);
        }
      }

      if (started) {
        ctx.stroke();
      }
    };

    // 이동평균선 그리기 (장기 → 단기 순서로 그려서 단기가 위에 보이도록)
    drawMA(ma3, COLORS.ma.ma3);
    drawMA(ma2, COLORS.ma.ma2);
    drawMA(ma1, COLORS.ma.ma1);

    // ── Y축에 MA 값 표시 ──
    const lastVisibleIdx = startIdx + visible.length - 1;
    const maLabels: Array<{ value: number; color: string; label: string }> = [];

    if (showMARef.current.ma1 && ma1 && ma1[lastVisibleIdx] !== null) {
      maLabels.push({
        value: ma1[lastVisibleIdx]!,
        color: COLORS.ma.ma1,
        label: `MA${MA_PERIODS.ma1}`,
      });
    }
    if (showMARef.current.ma2 && ma2 && ma2[lastVisibleIdx] !== null) {
      maLabels.push({
        value: ma2[lastVisibleIdx]!,
        color: COLORS.ma.ma2,
        label: `MA${MA_PERIODS.ma2}`,
      });
    }
    if (showMARef.current.ma3 && ma3 && ma3[lastVisibleIdx] !== null) {
      maLabels.push({
        value: ma3[lastVisibleIdx]!,
        color: COLORS.ma.ma3,
        label: `MA${MA_PERIODS.ma3}`,
      });
    }

    for (const { value, color } of maLabels) {
      const y = toY(value);
      if (y >= candleAreaTop && y <= candleAreaBottom) {
        // 그리드 라인
        // ctx.strokeStyle = color;
        // ctx.lineWidth = 1;
        // ctx.setLineDash([2, 2]);
        // ctx.beginPath();
        // ctx.moveTo(0, y);
        // ctx.lineTo(candleAreaRight, y);
        // ctx.stroke();
        // ctx.setLineDash([]);

        // 가격 레이블 (배경 없이 색상만)
        ctx.fillStyle = color;
        ctx.textAlign = "left";
        ctx.font = "11px monospace";
        ctx.fillText(formatPrice(Math.round(value)), chartRight + 6, y + 3);
      }
    }

    // ── 마지막 캔들의 종가 표시 (가장 최근 캔들의 종가) - 제일 위에 그리기 ──
    if (
      lastCandle &&
      lastCloseY >= candleAreaTop &&
      lastCloseY <= candleAreaBottom
    ) {
      const isBull = lastCandle.c >= lastCandle.o;
      const bgColor = isBull ? COLORS.bullCandle : COLORS.bearCandle;

      // 배경색
      ctx.fillStyle = bgColor;
      ctx.fillRect(chartRight, lastCloseY - 10, LAYOUT.priceAxisWidth, 20);

      // 그리드 라인 (캔들 영역까지)
      ctx.strokeStyle = COLORS.gridLine;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(0, lastCloseY);
      ctx.lineTo(candleAreaRight, lastCloseY);
      ctx.stroke();

      // 종가 레이블 (가장 우측에 표시) - Y 축 다른 라벨들과 동일한 색상
      ctx.fillStyle = COLORS.currentText;
      ctx.fillText(
        formatPrice(Math.round(lastCloseLevel)),
        chartRight + 6,
        lastCloseY + 4,
      );
    }

    // ── 거래량 구분선 (드래그 핸들) ──
    const isHoveringDivider =
      mouseRef.current.y >= volumeTop - 3 &&
      mouseRef.current.y <= volumeTop + 3 &&
      mouseRef.current.x >= 0 &&
      mouseRef.current.x <= chartRight;
    const isDraggingDivider = volumeSplitterDragRef.current.isDown;

    // 구분선 배경 하이라이트 (호버/드래그 시)
    if (isHoveringDivider || isDraggingDivider) {
      ctx.fillStyle = "rgba(120,123,134,0.15)";
      ctx.fillRect(0, volumeTop - 3, chartRight, 6);
    }

    // 구분선
    ctx.strokeStyle =
      isHoveringDivider || isDraggingDivider
        ? COLORS.crosshair
        : COLORS.axisBorder;
    ctx.lineWidth = isHoveringDivider || isDraggingDivider ? 2 : 1;
    ctx.beginPath();
    ctx.moveTo(0, volumeTop);
    ctx.lineTo(chartRight, volumeTop);
    ctx.stroke();

    // 구분선 중앙 핸들 점 (호버/드래그 시)
    if (isHoveringDivider || isDraggingDivider) {
      const dotY = volumeTop;
      const dotX = chartRight / 2;
      ctx.fillStyle = COLORS.crosshair;
      for (let d = -8; d <= 8; d += 4) {
        ctx.beginPath();
        ctx.arc(dotX + d, dotY, 1.5, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // ── 축 경계선 ──
    ctx.strokeStyle = COLORS.axisBorder;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(chartRight, 0);
    ctx.lineTo(chartRight, chartBottom);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, chartBottom);
    ctx.lineTo(chartRight, chartBottom);
    ctx.stroke();

    // ── 크로스헤어 ──
    const mx = mouseRef.current.x;
    const my = mouseRef.current.y;
    if (mx >= 0 && mx <= chartRight && my >= 0 && my <= chartBottom) {
      ctx.strokeStyle = COLORS.crosshair;
      ctx.lineWidth = 1;
      ctx.setLineDash([4, 4]);

      ctx.beginPath();
      ctx.moveTo(mx, 0);
      ctx.lineTo(mx, chartBottom);
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(0, my);
      ctx.lineTo(candleAreaRight, my);
      ctx.stroke();

      ctx.setLineDash([]);

      // 가격 레이블 (우측 축)
      if (my >= candleAreaTop && my <= candleAreaBottom) {
        const hoverPrice =
          priceMax -
          ((my - candleAreaTop) / (candleAreaBottom - candleAreaTop)) *
            priceRange;
        ctx.fillStyle = COLORS.crosshair;
        ctx.fillRect(chartRight, my - 10, LAYOUT.priceAxisWidth, 20);
        ctx.fillStyle = "#ffffff";
        ctx.textAlign = "left";
        ctx.font = "11px monospace";
        ctx.fillText(
          formatPrice(Math.round(hoverPrice)),
          chartRight + 6,
          my + 4,
        );
      }

      // 시간 레이블 (하단 축)
      const hoverIdx = Math.floor(offsetIndexRef.current + mx / step);
      if (hoverIdx >= 0 && hoverIdx < candles.length) {
        const timeLabel = formatTimeDetailed(candles[hoverIdx].t);
        const labelW = 130;
        ctx.fillStyle = COLORS.crosshair;
        ctx.fillRect(
          mx - labelW / 2,
          chartBottom,
          labelW,
          LAYOUT.timeAxisHeight,
        );
        ctx.fillStyle = "#ffffff";
        ctx.textAlign = "center";
        ctx.font = "11px monospace";
        ctx.fillText(timeLabel, mx, chartBottom + 18);
      }
    }
  }, []);

  // ─── 애니메이션 루프 ──────────────────────────────────────────────────────

  const startLoop = useCallback(() => {
    const loop = () => {
      draw();
      animFrameRef.current = requestAnimationFrame(loop);
    };
    animFrameRef.current = requestAnimationFrame(loop);
  }, [draw]);

  // ─── 캔버스 리사이즈 ──────────────────────────────────────────────────────

  const resizeCanvas = useCallback(() => {
    const canvas = canvasRef.current;
    const container = containerRef.current;
    if (!canvas || !container) return;
    const dpr = window.devicePixelRatio || 1;
    const rect = container.getBoundingClientRect();
    canvas.width = Math.round(rect.width * dpr);
    canvas.height = Math.round(rect.height * dpr);
    canvas.style.width = `${rect.width}px`;
    canvas.style.height = `${rect.height}px`;
    const ctx = canvas.getContext("2d");
    if (ctx) ctx.scale(dpr, dpr);
  }, []);

  // ─── 과거 데이터 로드 (ref 함수 - 항상 최신 상태 참조, 클로저 stale 없음) ──

  const loadOlderDataRef = useRef(async (oldestTs: number) => {
    try {
      const to = oldestTs - 1;
      const from = to - RESOLUTION * 60 * 1000 * FETCH_COUNT;
      const older = await fetchCandles(selectedSymbolRef.current, from, to);

      if (older.length === 0) {
        noMoreOlderRef.current = true;
      } else {
        const existingTs = new Set(candlesRef.current.map((c) => c.t));
        const newCandles = older.filter((c) => !existingTs.has(c.t));
        if (newCandles.length > 0) {
          const prevLen = candlesRef.current.length;
          const addedCount = newCandles.length;
          candlesRef.current = [...newCandles, ...candlesRef.current];

          // offset 조정
          offsetIndexRef.current += addedCount;

          // 드래그 중이면 dragStartIndex도 함께 조정
          if (mouseRef.current.isDown) {
            mouseRef.current.dragStartIndex += addedCount;
          }

          loadedRangeRef.current = {
            oldestTs: candlesRef.current[0].t,
            newestTs: candlesRef.current[candlesRef.current.length - 1].t,
          };
          // 성공적으로 로드했으므로 다음 요청 가능하도록 리셋
          lastRequestedOlderTsRef.current = null;
        } else {
          // 새 데이터가 없으면 더 이상 요청하지 않음
          noMoreOlderRef.current = true;
        }
      }
    } catch {
      // 실패 시 재시도 가능하도록 리셋
      lastRequestedOlderTsRef.current = null;
    } finally {
      fetchingDirectionRef.current = null;
    }
  });

  // ─── 최신 데이터 로드 (ref 함수) ──────────────────────────────────────────

  const loadNewerDataRef = useRef(async (newestTs: number) => {
    try {
      const from = newestTs + 1;
      const to = Date.now();
      if (from >= to) {
        noMoreNewerRef.current = true;
        fetchingDirectionRef.current = null;
        return;
      }
      const newer = await fetchCandles(selectedSymbolRef.current, from, to);

      if (newer.length === 0) {
        noMoreNewerRef.current = true;
      } else {
        const existingTs = new Set(candlesRef.current.map((c) => c.t));
        const newCandles = newer.filter((c) => !existingTs.has(c.t));
        if (newCandles.length > 0) {
          candlesRef.current = [...candlesRef.current, ...newCandles];
          loadedRangeRef.current = {
            oldestTs: candlesRef.current[0].t,
            newestTs: candlesRef.current[candlesRef.current.length - 1].t,
          };
          // 성공적으로 로드했으므로 다음 요청 가능하도록 리셋
          lastRequestedNewerTsRef.current = null;
        } else {
          // 새 데이터가 없으면 더 이상 요청하지 않음
          noMoreNewerRef.current = true;
        }
      }
    } catch {
      // 실패 시 재시도 가능하도록 리셋
      lastRequestedNewerTsRef.current = null;
    } finally {
      fetchingDirectionRef.current = null;
    }
  });

  // ─── 뷰포트 기반 데이터 로드 필요 여부 체크 (ref 함수) ───────────────────
  // ref 함수로 만들어 항상 최신 상태를 참조 → useCallback 클로저 stale 문제 없음
  // 중복 호출 방지 3중 잠금:
  //   1) fetchingDirectionRef: 현재 로드 중 여부 (동기 설정)
  //   2) lastRequestedOlderTsRef / lastRequestedNewerTsRef: 같은 경계 재요청 방지
  //   3) noMoreOlderRef / noMoreNewerRef: 더 이상 데이터 없음 플래그

  const checkAndLoadDataRef = useRef(() => {
    const candles = candlesRef.current;
    if (candles.length === 0) return;

    // 잠금: 이미 로드 중이면 즉시 리턴 (호출이 끝날 때까지 대기)
    if (fetchingDirectionRef.current !== null) return;

    const step = candleWidthRef.current + CANDLE.gap;
    const canvas = canvasRef.current;
    if (!canvas) return;

    const dpr = window.devicePixelRatio || 1;
    const chartRight = canvas.width / dpr - LAYOUT.priceAxisWidth;
    const visibleCount = Math.ceil(chartRight / step);

    const leftIdx = Math.floor(offsetIndexRef.current);
    const rightIdx = leftIdx + visibleCount;

    // 왼쪽 끝 근처 → 과거 데이터 필요
    if (leftIdx < PRELOAD_THRESHOLD && !noMoreOlderRef.current) {
      const currentOldestTs = candles[0].t;
      // 잠금 2: 이미 이 경계로 요청했으면 스킵
      if (lastRequestedOlderTsRef.current === currentOldestTs) return;

      lastRequestedOlderTsRef.current = currentOldestTs;
      fetchingDirectionRef.current = "older";
      loadOlderDataRef.current(currentOldestTs);
      return;
    }

    // 오른쪽 끝 근처 → 최신 데이터 필요
    if (
      rightIdx >= candles.length - PRELOAD_THRESHOLD &&
      !noMoreNewerRef.current
    ) {
      const currentNewestTs = candles[candles.length - 1].t;
      // 잠금 2: 이미 이 경계로 요청했으면 스킵
      if (lastRequestedNewerTsRef.current === currentNewestTs) return;

      lastRequestedNewerTsRef.current = currentNewestTs;
      fetchingDirectionRef.current = "newer";
      loadNewerDataRef.current(currentNewestTs);
    }
  });

  // ─── 마우스 이벤트 핸들러 ─────────────────────────────────────────────────

  const getCanvasPos = useCallback((e: MouseEvent | WheelEvent) => {
    const canvas = canvasRef.current;
    if (!canvas) return { x: 0, y: 0 };
    const rect = canvas.getBoundingClientRect();
    return { x: e.clientX - rect.left, y: e.clientY - rect.top };
  }, []);

  /** 현재 마우스 X가 Y축 영역(가격 축)인지 판별 */
  const isOnYAxis = useCallback((x: number): boolean => {
    const canvas = canvasRef.current;
    if (!canvas) return false;
    const dpr = window.devicePixelRatio || 1;
    const W = canvas.width / dpr;
    return x >= W - LAYOUT.priceAxisWidth;
  }, []);

  /** 현재 마우스 Y가 거래량 구분선 위인지 판별 (±4px 허용) */
  const isOnVolumeDivider = useCallback((x: number, y: number): boolean => {
    const canvas = canvasRef.current;
    if (!canvas) return false;
    const dpr = window.devicePixelRatio || 1;
    const H = canvas.height / dpr;
    const chartBottom = H - LAYOUT.timeAxisHeight;
    const volumeTop = chartBottom - volumeHeightRef.current;
    const chartRight = canvas.width / dpr - LAYOUT.priceAxisWidth;
    return (
      x >= 0 && x <= chartRight && y >= volumeTop - 4 && y <= volumeTop + 4
    );
  }, []);

  const handleMouseMove = useCallback(
    (e: MouseEvent) => {
      const { x, y } = getCanvasPos(e);
      mouseRef.current.x = x;
      mouseRef.current.y = y;

      // ── 거래량 구분선 드래그 중 ──
      if (volumeSplitterDragRef.current.isDown) {
        const canvas = canvasRef.current;
        if (canvas) {
          const dpr = window.devicePixelRatio || 1;
          const H = canvas.height / dpr;
          const chartBottom = H - LAYOUT.timeAxisHeight;
          // 구분선을 아래로 내리면 거래량 패널 커짐
          const dy = volumeSplitterDragRef.current.startY - y;
          const newHeight = Math.max(
            30,
            Math.min(
              chartBottom * 0.6,
              volumeSplitterDragRef.current.startHeight + dy,
            ),
          );
          volumeHeightRef.current = newHeight;
        }
        mouseRef.current.x = -1;
        mouseRef.current.y = -1;
        return;
      }

      // ── Y축 드래그 중 ──
      if (yAxisDragRef.current.isDown) {
        const dy = yAxisDragRef.current.startY - y;

        // Y축 드래그는 항상 스케일 조정 (줌 인/아웃)
        const sensitivity = 0.005;
        const newScale = Math.max(
          0.1,
          Math.min(
            20,
            yAxisDragRef.current.startScale * (1 + dy * sensitivity),
          ),
        );
        priceScaleRef.current = newScale;

        mouseRef.current.x = -1;
        mouseRef.current.y = -1;
        return;
      }

      // ── 차트 영역 드래그 중 ──
      if (mouseRef.current.isDown) {
        const dx = x - mouseRef.current.dragStartX;
        const step = candleWidthRef.current + CANDLE.gap;
        const newOffset = mouseRef.current.dragStartIndex - dx / step;
        const candles = candlesRef.current;
        offsetIndexRef.current = Math.max(
          0,
          Math.min(candles.length - 1, newOffset),
        );
        checkAndLoadDataRef.current();
      }

      // 호버 캔들 업데이트 (차트 영역에서만)
      if (!isOnYAxis(x)) {
        const step = candleWidthRef.current + CANDLE.gap;
        const hoverIdx = Math.floor(offsetIndexRef.current + x / step);
        const candles = candlesRef.current;
        if (hoverIdx >= 0 && hoverIdx < candles.length) {
          setHoveredCandle(candles[hoverIdx]);
        } else {
          setHoveredCandle(null);
        }
      } else {
        setHoveredCandle(null);
      }

      // 커서 변경
      const canvas = canvasRef.current;
      if (canvas) {
        if (isOnVolumeDivider(x, y)) {
          canvas.style.cursor = "row-resize";
        } else if (isOnYAxis(x)) {
          canvas.style.cursor = "ns-resize";
        } else {
          canvas.style.cursor = "crosshair";
        }
      }
    },
    [getCanvasPos, isOnYAxis, isOnVolumeDivider],
  );

  const handleMouseDown = useCallback(
    (e: MouseEvent) => {
      const { x, y } = getCanvasPos(e);

      if (isOnVolumeDivider(x, y)) {
        // 거래량 구분선 드래그 시작
        volumeSplitterDragRef.current = {
          isDown: true,
          startY: y,
          startHeight: volumeHeightRef.current,
        };
      } else if (isOnYAxis(x)) {
        // Y축 드래그 시작 (스케일 조정용)
        yAxisDragRef.current = {
          isDown: true,
          startY: y,
          startScale: priceScaleRef.current,
        };
      } else {
        // 차트 영역 드래그 시작
        mouseRef.current.isDown = true;
        mouseRef.current.dragStartX = x;
        mouseRef.current.dragStartIndex = offsetIndexRef.current;
      }
    },
    [getCanvasPos, isOnYAxis, isOnVolumeDivider],
  );

  const handleMouseUp = useCallback(() => {
    mouseRef.current.isDown = false;
    yAxisDragRef.current.isDown = false;
    volumeSplitterDragRef.current.isDown = false;
  }, []);

  const handleMouseLeave = useCallback(() => {
    mouseRef.current.x = -1;
    mouseRef.current.y = -1;
    mouseRef.current.isDown = false;
    yAxisDragRef.current.isDown = false;
    volumeSplitterDragRef.current.isDown = false;
    setHoveredCandle(null);
    const canvas = canvasRef.current;
    if (canvas) canvas.style.cursor = "crosshair";
  }, []);

  /** Y축 더블클릭 → 자동 스케일 리셋 */
  const handleDblClick = useCallback(
    (e: MouseEvent) => {
      const { x } = getCanvasPos(e);
      if (isOnYAxis(x)) {
        priceScaleRef.current = 1.0;
      }
    },
    [getCanvasPos, isOnYAxis],
  );

  const handleWheel = useCallback(
    (e: WheelEvent) => {
      e.preventDefault();
      const { x } = getCanvasPos(e);
      const step = candleWidthRef.current + CANDLE.gap;
      const centerIdx = offsetIndexRef.current + x / step;

      if (e.deltaY < 0) {
        candleWidthRef.current = Math.min(
          CANDLE.maxWidth,
          candleWidthRef.current * ZOOM_FACTOR,
        );
      } else {
        candleWidthRef.current = Math.max(
          CANDLE.minWidth,
          candleWidthRef.current / ZOOM_FACTOR,
        );
      }

      const newStep = candleWidthRef.current + CANDLE.gap;
      offsetIndexRef.current = Math.max(0, centerIdx - x / newStep);

      // 줌 후에도 경계 체크
      checkAndLoadDataRef.current();
    },
    [getCanvasPos],
  );

  // ─── 초기화 ───────────────────────────────────────────────────────────────

  useEffect(() => {
    if (isInitializedRef.current) return;
    isInitializedRef.current = true;

    resizeCanvas();
    startLoop();

    const init = async () => {
      try {
        const to = Date.now();
        const from = to - RESOLUTION * 60 * 1000 * FETCH_COUNT;
        const candles = await fetchCandles(selectedSymbolRef.current, from, to);
        if (candles.length === 0) throw new Error("데이터 없음");
        candlesRef.current = candles;

        // 로드된 범위 초기화
        loadedRangeRef.current = {
          oldestTs: candles[0].t,
          newestTs: candles[candles.length - 1].t,
        };

        const canvas = canvasRef.current;
        if (canvas) {
          const dpr = window.devicePixelRatio || 1;
          const chartRight = canvas.width / dpr - LAYOUT.priceAxisWidth;

          // 3일치 데이터 계산 (30분봉 기준: 3일 = 72시간 = 144개 캔들)
          const threeDaysCandles = (3 * 24 * 60) / RESOLUTION; // 144개
          const targetVisibleCandles = Math.min(
            threeDaysCandles,
            candles.length,
          );

          // 3일치가 보이도록 캔들 너비 계산
          const calculatedWidth =
            Math.floor(chartRight / targetVisibleCandles) - CANDLE.gap;
          candleWidthRef.current = Math.max(
            CANDLE.minWidth,
            Math.min(CANDLE.maxWidth, calculatedWidth),
          );

          const visibleCount = Math.floor(
            chartRight / (candleWidthRef.current + CANDLE.gap),
          );
          // 오른쪽 여백 30% 추가
          const rightMarginCount = Math.floor(visibleCount * 0.3);
          offsetIndexRef.current = Math.max(
            0,
            candles.length - visibleCount + rightMarginCount,
          );
        }
        setChartStatus("ok");
      } catch (e) {
        setErrorMsg(e instanceof Error ? e.message : "알 수 없는 오류");
        setChartStatus("error");
      }
    };

    init();

    const canvas = canvasRef.current;
    if (canvas) {
      canvas.addEventListener("mousemove", handleMouseMove);
      canvas.addEventListener("mousedown", handleMouseDown);
      canvas.addEventListener("mouseup", handleMouseUp);
      canvas.addEventListener("mouseleave", handleMouseLeave);
      canvas.addEventListener("wheel", handleWheel, { passive: false });
      canvas.addEventListener("dblclick", handleDblClick);
    }

    const handleResize = () => resizeCanvas();
    window.addEventListener("resize", handleResize);

    return () => {
      cancelAnimationFrame(animFrameRef.current);
      if (canvas) {
        canvas.removeEventListener("mousemove", handleMouseMove);
        canvas.removeEventListener("mousedown", handleMouseDown);
        canvas.removeEventListener("mouseup", handleMouseUp);
        canvas.removeEventListener("mouseleave", handleMouseLeave);
        canvas.removeEventListener("wheel", handleWheel);
        canvas.removeEventListener("dblclick", handleDblClick);
      }
      window.removeEventListener("resize", handleResize);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // ─── 티커 목록 로드 ───────────────────────────────────────────────────────
  useEffect(() => {
    const loadTickers = async () => {
      try {
        const tickerList = await fetchTickers();
        setTickers(tickerList);
      } catch (e) {
        console.error("티커 목록 로드 실패:", e);
      }
    };
    loadTickers();
  }, []);

  // ─── 심볼 변경 시 차트 재로드 ─────────────────────────────────────────────
  useEffect(() => {
    if (!isInitializedRef.current) return;

    const reloadChart = async () => {
      try {
        setChartStatus("loading");
        const to = Date.now();
        const from = to - RESOLUTION * 60 * 1000 * FETCH_COUNT;
        const candles = await fetchCandles(selectedSymbol, from, to);
        if (candles.length === 0) throw new Error("데이터 없음");

        candlesRef.current = candles;
        loadedRangeRef.current = {
          oldestTs: candles[0].t,
          newestTs: candles[candles.length - 1].t,
        };

        // 플래그 리셋
        noMoreOlderRef.current = false;
        noMoreNewerRef.current = false;
        lastRequestedOlderTsRef.current = null;
        lastRequestedNewerTsRef.current = null;

        // Y축 스케일 리셋 (자동 스케일로 복귀)
        priceScaleRef.current = 1.0;

        const canvas = canvasRef.current;
        if (canvas) {
          const dpr = window.devicePixelRatio || 1;
          const chartRight = canvas.width / dpr - LAYOUT.priceAxisWidth;

          // 3일치 데이터 계산 (30분봉 기준: 3일 = 72시간 = 144개 캔들)
          const threeDaysCandles = (3 * 24 * 60) / RESOLUTION; // 144개
          const targetVisibleCandles = Math.min(
            threeDaysCandles,
            candles.length,
          );

          // 3일치가 보이도록 캔들 너비 계산
          const calculatedWidth =
            Math.floor(chartRight / targetVisibleCandles) - CANDLE.gap;
          candleWidthRef.current = Math.max(
            CANDLE.minWidth,
            Math.min(CANDLE.maxWidth, calculatedWidth),
          );

          const visibleCount = Math.floor(
            chartRight / (candleWidthRef.current + CANDLE.gap),
          );
          const rightMarginCount = Math.floor(visibleCount * 0.3);
          offsetIndexRef.current = Math.max(
            0,
            candles.length - visibleCount + rightMarginCount,
          );
        }
        setChartStatus("ok");
      } catch (e) {
        setErrorMsg(e instanceof Error ? e.message : "알 수 없는 오류");
        setChartStatus("error");
      }
    };

    reloadChart();
  }, [selectedSymbol]);

  // ─── 렌더 ─────────────────────────────────────────────────────────────────

  const bullColor = COLORS.bullCandle;
  const bearColor = COLORS.bearCandle;

  return (
    <div
      style={{
        width: "100vw",
        height: "100vh",
        background: COLORS.background,
        display: "flex",
        flexDirection: "column",
        overflow: "hidden",
        fontFamily: "sans-serif",
      }}
    >
      {/* ── 헤더 ── */}
      <div
        style={{
          display: "flex",
          alignItems: "center",
          gap: 16,
          padding: "6px 16px",
          borderBottom: `1px solid ${COLORS.axisBorder}`,
          flexShrink: 0,
          minHeight: 36,
        }}
      >
        {/* 코인 선택 셀렉트박스 */}
        <div style={{ width: 200 }}>
          <Select
            value={
              tickers.length > 0
                ? {
                    value: selectedSymbol,
                    label: selectedSymbol.toUpperCase().replace("_", " / "),
                  }
                : null
            }
            onChange={(option) => {
              if (option) setSelectedSymbol(option.value);
            }}
            options={tickers.map((ticker) => ({
              value: ticker.symbol,
              label: ticker.symbol.toUpperCase().replace("_", " / "),
            }))}
            isSearchable={true}
            placeholder="코인 선택..."
            styles={{
              control: (base) => ({
                ...base,
                backgroundColor: "#2a2e39",
                borderColor: "#2a2e39",
                minHeight: 28,
                fontSize: 14,
                cursor: "pointer",
              }),
              singleValue: (base) => ({
                ...base,
                color: "#d1d4dc",
                fontWeight: 700,
              }),
              input: (base) => ({
                ...base,
                color: "#d1d4dc",
              }),
              menu: (base) => ({
                ...base,
                backgroundColor: "#2a2e39",
                border: "1px solid #3a3e49",
              }),
              option: (base, state) => ({
                ...base,
                backgroundColor: state.isFocused ? "#3a3e49" : "#2a2e39",
                color: "#d1d4dc",
                cursor: "pointer",
                fontSize: 13,
              }),
              placeholder: (base) => ({
                ...base,
                color: "#787b86",
              }),
            }}
          />
        </div>
        <span
          style={{
            color: COLORS.axisText,
            fontSize: 12,
            background: "#2a2e39",
            padding: "2px 6px",
            borderRadius: 3,
          }}
        >
          {RESOLUTION}분
        </span>
        {/* OHLCV 정보 */}
        {hoveredCandle &&
          (() => {
            const isBull = hoveredCandle.c >= hoveredCandle.o;
            const priceColor = isBull ? bullColor : bearColor;
            return (
              <div
                style={{
                  display: "flex",
                  gap: 10,
                  fontSize: 12,
                  marginLeft: 8,
                }}
              >
                {[
                  { label: "O", val: formatPrice(hoveredCandle.o) },
                  { label: "H", val: formatPrice(hoveredCandle.h) },
                  { label: "L", val: formatPrice(hoveredCandle.l) },
                  { label: "C", val: formatPrice(hoveredCandle.c) },
                ].map(({ label, val }) => (
                  <span key={label} style={{ color: COLORS.axisText }}>
                    {label} <span style={{ color: priceColor }}>{val}</span>
                  </span>
                ))}
                <span style={{ color: COLORS.axisText }}>
                  V{" "}
                  <span style={{ color: "#d1d4dc" }}>
                    {formatVolume(hoveredCandle.v)}
                  </span>
                </span>
              </div>
            );
          })()}

        {/* MA 토글 버튼 */}
        <div style={{ display: "flex", gap: 6, marginLeft: "auto" }}>
          {[
            {
              key: "ma1" as const,
              period: MA_PERIODS.ma1,
              color: COLORS.ma.ma1,
            },
            {
              key: "ma2" as const,
              period: MA_PERIODS.ma2,
              color: COLORS.ma.ma2,
            },
            {
              key: "ma3" as const,
              period: MA_PERIODS.ma3,
              color: COLORS.ma.ma3,
            },
          ].map(({ key, period, color }) => (
            <button
              key={key}
              onClick={() => {
                setShowMA((prev) => ({ ...prev, [key]: !prev[key] }));
              }}
              style={{
                padding: "3px 8px",
                fontSize: 11,
                fontWeight: 600,
                border: `1px solid ${showMA[key] ? color : COLORS.axisBorder}`,
                background: showMA[key] ? color : "transparent",
                color: showMA[key] ? "#131722" : color,
                borderRadius: 3,
                cursor: "pointer",
                transition: "all 0.2s",
              }}
            >
              MA{period}
            </button>
          ))}
        </div>
      </div>

      {/* ── 차트 캔버스 영역 ── */}
      <div
        ref={containerRef}
        style={{
          flex: 1,
          position: "relative",
          overflow: "hidden",
          cursor: "crosshair",
        }}
      >
        {/* 로딩 오버레이 */}
        {chartStatus === "loading" && (
          <div
            style={{
              position: "absolute",
              inset: 0,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              color: COLORS.axisText,
              fontSize: 14,
              zIndex: 10,
              pointerEvents: "none",
            }}
          >
            데이터 로딩 중...
          </div>
        )}

        {/* 에러 오버레이 */}
        {chartStatus === "error" && (
          <div
            style={{
              position: "absolute",
              inset: 0,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              color: COLORS.bearCandle,
              fontSize: 14,
              zIndex: 10,
              pointerEvents: "none",
            }}
          >
            오류: {errorMsg}
          </div>
        )}

        <canvas
          ref={canvasRef}
          style={{ display: "block", width: "100%", height: "100%" }}
        />
      </div>
    </div>
  );
}
