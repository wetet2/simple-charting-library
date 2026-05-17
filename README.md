# ⚠️ 테스트 프로젝트입니다 ⚠️
## **프로덕션 환경에서 절대 사용하지 마세요!**
---

# Simple Charting Library

암호화폐 시세 차트를 렌더링하는 간단한 웹 기반 차팅 라이브러리입니다. (테스트용)

## 📌 **중요 공지사항**

> ⚠️ **이 프로젝트는 테스트/데모용입니다.**
> - 실제 거래 시스템으로 사용할 수 없습니다.
> - 성능이나 정확성이 보장되지 않습니다.
> - 언제든지 기능이 변경되거나 제거될 수 있습니다.

---

## 🎯 개발 기능

### 1. **차트 렌더링**
- Canvas 기반 실시간 캔들 차트 렌더링
- 부드러운 줌 인/아웃 기능
- 패닝 (드래그) 기능으로 차트 이동
- 자동 데이터 미리로드 (스크롤 시 추가 데이터 자동 로드)

### 2. **캔들 데이터**
- OHLCV (Open, High, Low, Close, Volume) 데이터 표시
- 실시간 캔들 데이터 API 조회
- 데이터 파싱 및 캐싱

### 3. **거래량 차트**
- 캔들 차트 아래에 거래량 표시
- 상승/하락 캔들에 따른 색상 구분 (빨강/파랑)

### 4. **기술적 분석**
- 이동평균 (Moving Average) 지원
- Crosshair (십자선) 및 마우스 호버 정보 표시

### 5. **UI 기능**
- 코인 심볼 선택 (React Select)
- 실시간 시세 정보 표시
- 그리드 라인 (Nice Grid Levels) 자동 계산

### 6. **API 라우트 (CORS 우회)**
- `/api/candles` - 캔들 데이터 조회 (프록시)
- `/api/tickers` - 코인 티커 목록 조회 (프록시)

---

## 🛠 기술 스택

- **프레임워크**: Next.js 16.2.6
- **UI 라이브러리**: React 19.2.4
- **드로잉**: Canvas API
- **선택 컴포넌트**: React Select 5.10.2
- **스타일링**: Tailwind CSS 4
- **언어**: TypeScript 5
- **린팅**: ESLint 9

---

## 📁 프로젝트 구조

```
app/
├── chart/
│   ├── page.tsx       # 메인 차트 페이지 (Client Component)
│   ├── types.ts       # TypeScript 인터페이스 정의
│   └── constants.ts   # 차트 설정 상수
├── api/
│   ├── candles/
│   │   └── route.ts   # 캔들 데이터 API (프록시)
│   └── tickers/
│       └── route.ts   # 코인 티커 API (프록시)
├── globals.css        # 전역 스타일
├── layout.tsx         # 레이아웃
└── page.tsx          # 메인 페이지
```

---

## 🚀 설치 및 실행

### 설치
```bash
npm install
# 또는
yarn install
```

### 개발 서버 실행
```bash
npm run dev
# 또는
yarn dev
```

서버는 `http://localhost:3000`에서 시작됩니다.

### 빌드
```bash
npm run build
npm start
```

---

## 📊 차트 설정 상수

### 기본 설정
- **DEFAULT_SYMBOL**: `btc_krw` (기본 심볼)
- **RESOLUTION**: `30` (30분 캔들)
- **FETCH_COUNT**: `300` (한 번에 조회할 캔들 수)

### 레이아웃
- **priceAxisWidth**: `80px` (우측 가격 축)
- **timeAxisHeight**: `30px` (하단 시간 축)
- **volumeHeight**: `80px` (거래량 영역 높이)

### 색상
- **상승 캔들** (양봉): `#EC444B` (빨강)
- **하락 캔들** (음봉): `#0E71E8` (파랑)
- **배경**: `#131722` (다크)

### 캔들 크기
- **기본**: `8px`
- **최소**: `1.5px`
- **최대**: `40px`

---

## 📝 주요 타입

### `Candle`
```typescript
{
  t: number;      // 타임스탬프 (ms)
  o: number;      // 시가
  h: number;      // 고가
  l: number;      // 저가
  c: number;      // 종가
  v: number;      // 거래량
}
```

### `CoinTicker`
```typescript
{
  symbol: string;      // 심볼
  last: string;        // 현재가
  open: string;        // 시가
  bid: string;         // 매수호가
  ask: string;         // 매도호가
  low: string;         // 저가
  high: string;        // 고가
  volume: string;      // 거래량
  change: string;      // 변동값
  changePercent: string;  // 변동률
}
```

---

## ⚙️ 주요 기능 구현

### Zoom 기능
- **Wheel Event**: 마우스 휠로 확대/축소
- **ZOOM_FACTOR**: `1.1` (확대/축소 배율)
- **minWidth ~ maxWidth**: 캔들 너비 범위 제한

### 팬 (Drag) 기능
- 마우스 드래그로 차트 이동
- 좌우 스크롤 가능

### 데이터 미리로드
- **PRELOAD_THRESHOLD**: `100` (스크롤 시 미리로드 기준)
- 자동으로 이전/이후 데이터 로드

### 이동평균
- **MA_PERIODS**: `[7, 25, 99]` (기본 이동평균 주기)

---

## ⚠️ 알려진 제한사항

- 테스트용이므로 실제 거래 데이터와는 다를 수 있습니다
- 성능 최적화가 완료되지 않았습니다
- 모바일 환경에서 테스트되지 않았습니다
- API 응답이 지연될 수 있습니다

---

## 📄 라이센스

테스트 프로젝트 - 자유롭게 사용 가능

---

**마지막 업데이트**: 2026년 5월 18일

⚠️ **다시 한 번 강조: 이 프로젝트는 테스트용입니다. 프로덕션 환경에서 사용하지 마세요!** ⚠️
