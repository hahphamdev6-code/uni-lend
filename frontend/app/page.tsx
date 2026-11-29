import { fetchServerItems } from "@/lib/api/serverApi";
import HomeClient from "./home-client";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const initialBackendItems = await fetchServerItems(0, 50);
  return <HomeClient initialBackendItems={initialBackendItems} />;
}
