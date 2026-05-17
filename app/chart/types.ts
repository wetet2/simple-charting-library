// 코인 티커 정보
export interface CoinTicker {
  symbol: string;
  last: string;
  open: string;
  bid: string;
  ask: string;
  low: string;
  high: string;
  volume: string;
  change: string;
  changePercent: string;
}

// 캔들 원시 데이터 (API 응답)
export interface RawCandle {
  t: number; // 타임스탬프 (ms)
  o: string; // 시가
  h: string; // 고가
  l: string; // 저가
  c: string; // 종가
  v: string; // 거래량
}

// 파싱된 캔들 데이터
export interface Candle {
  t: number; // 타임스탬프 (ms)
  o: number; // 시가
  h: number; // 고가
  l: number; // 저가
  c: number; // 종가
  v: number; // 거래량
}

// API 응답 타입
export interface CandleApiResponse {
  success: boolean;
  data: RawCandle[];
}

// 차트 뷰포트 상태
export interface ChartViewport {
  startIndex: number; // 보이는 첫 번째 캔들 인덱스
  endIndex: number; // 보이는 마지막 캔들 인덱스
  candleWidth: number; // 캔들 하나의 픽셀 너비
}

// 마우스 상태
export interface MouseState {
  x: number;
  y: number;
  isDown: boolean;
  dragStartX: number;
  dragStartIndex: number;
}

// 차트 레이아웃 상수
export interface ChartLayout {
  paddingLeft: number;
  paddingRight: number;
  paddingTop: number;
  paddingBottom: number;
  priceAxisWidth: number;
  timeAxisHeight: number;
  volumeHeight: number;
}
