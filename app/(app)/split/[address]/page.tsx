import type { Address } from "@solana/kit";
import { GroupScreen } from "../../../components/screens/group-screen";

export const metadata = { title: "Group · Solvex" };

export default async function GroupPage({
  params,
}: {
  params: Promise<{ address: string }>;
}) {
  const { address } = await params;
  return <GroupScreen address={address as Address} />;
}
