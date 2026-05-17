// API 기본 URL (Next.js 프록시 라우트 사용 - CORS 우회)
export const API_BASE_URL = "/api/candles";

// 코인 티커 목록 API (Next.js 프록시 라우트)
export const TICKER_API_URL = "/api/tickers";

// 기본 심볼 및 해상도
export const DEFAULT_SYMBOL = "btc_krw";
export const RESOLUTION = 30; // 분 단위

// 한 번에 조회할 캔들 수
export const FETCH_COUNT = 300;

// 차트 레이아웃
export const LAYOUT = {
  paddingTop: 20,
  paddingBottom: 0,
  paddingLeft: 0,
  paddingRight: 0,
  priceAxisWidth: 80, // 우측 가격 축 너비
  timeAxisHeight: 30, // 하단 시간 축 높이
  volumeHeight: 80, // 거래량 영역 높이
  volumeGap: 4, // 거래량 영역과 캔들 영역 사이 간격
} as const;

// 캔들 기본 설정
export const CANDLE = {
  defaultWidth: 8, // 기본 캔들 너비 (px)
  minWidth: 1.5, // 최소 캔들 너비
  maxWidth: 40, // 최대 캔들 너비
  gap: 2, // 캔들 간격 (px)
  wickWidth: 1, // 심지 너비
} as const;

// 색상
export const COLORS = {
  background: "#131722",
  gridLine: "#1e2130",
  axisText: "#787b86",
  currentText: "#ffffff",
  axisBorder: "#2a2e39",
  bullCandle: "rgb(236, 68, 75)", // 상승 캔들 (양봉)
  bearCandle: "rgb(14, 113, 232)", // 하락 캔들 (음봉)
  bullVolume: "rgba(236, 68, 75, 0.5)",
  bearVolume: "rgba(14, 113, 232, 0.5)",
  crosshair: "#787b86",
  tooltip: {
    background: "#1e2130",
    border: "#2a2e39",
    text: "#d1d4dc",
    up: "rgb(236, 68, 75)",
    down: "rgb(14, 113, 232)",
  },
  ma: {
    ma1: "#f0b90b", // 단기 이동평균선 (노란색)
    ma2: "#2962ff", // 중기 이동평균선 (파란색)
    ma3: "#e91e63", // 장기 이동평균선 (분홍색)
  },
} as const;

// 이동평균선 설정
export const MA_PERIODS = {
  ma1: 5, // 단기
  ma2: 20, // 중기
  ma3: 60, // 장기
} as const;

// 그리드 라인 수
export const GRID_LINES_Y = 6;
export const GRID_LINES_X = 6;

// 스크롤 시 미리 로드할 여유 캔들 수
export const PRELOAD_THRESHOLD = 30;

// 줌 배율
export const ZOOM_FACTOR = 1.1;
