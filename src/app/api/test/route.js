import { NextResponse } from "next/server";
import pool from "@/lib/db";

export async function GET() {
  try {
    const [rows] = await pool.query("SELECT 1");
    return NextResponse.json({ message: "DB Connected ✅", rows });
  } catch (error) {
    return NextResponse.json({ error: "DB Failed ❌" }, { status: 500 });
  }
}