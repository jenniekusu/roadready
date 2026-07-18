import { PhoneController } from "@/components/phone-controller";

export default async function ControllerPage({ searchParams }: { searchParams: Promise<{ session?: string }> }) {
  const params = await searchParams;
  const session = (params.session ?? "DRIVE24").replace(/[^a-zA-Z0-9-]/g, "").slice(0, 24) || "DRIVE24";
  return <PhoneController session={session} />;
}
