import type { Metadata } from "next";
import { Junction } from "@/components/junction";
import "./junction.css";
import "./studio.css";

export const metadata: Metadata = { title: "Junction Lab · RoadReady" };

export default async function JunctionPage({ searchParams }: {
  searchParams: Promise<{ studio?: string }>;
}) {
  return <Junction studio={(await searchParams).studio === "1"} />;
}
