import { NextResponse } from "next/server";

const KORBIT_TICKER_URL = "https://indra.korbit.co.kr/v1/tickers/24h";

export async function GET() {
  try {
    const response = await fetch(KORBIT_TICKER_URL, {
      headers: {
        "Content-Type": "application/json",
      },
    });

    if (!response.ok) {
      return NextResponse.json(
        { success: false, error: "티커 데이터 조회 실패" },
        { status: response.status },
      );
    }

    const data = await response.json();

    return NextResponse.json({
      success: true,
      data: data?.data,
    });
  } catch (error) {
    console.error("티커 API 오류:", error);
    return NextResponse.json(
      { success: false, error: "서버 오류" },
      { status: 500 },
    );
  }
}
