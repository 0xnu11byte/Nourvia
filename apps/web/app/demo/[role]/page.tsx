import { notFound } from "next/navigation";
import Admin from "../../admin/page";
import Donor from "../../donor/page";
import Kitchen from "../../kitchen/page";
import Recovery from "../../recovery/page";
import Shelter from "../../shelter/page";
import Volunteer from "../../volunteer/page";

const workspaces = {
  admin: Admin,
  donor: Donor,
  kitchen: Kitchen,
  recovery: Recovery,
  shelter: Shelter,
  volunteer: Volunteer,
};

export const dynamicParams = false;

export function generateStaticParams() {
  return Object.keys(workspaces).map((role) => ({ role }));
}

export default async function DemoRole({
  params,
}: {
  params: Promise<{ role: string }>;
}) {
  const { role } = await params;

  if (!Object.hasOwn(workspaces, role)) notFound();

  const Workspace = workspaces[role as keyof typeof workspaces];

  return <Workspace />;
}