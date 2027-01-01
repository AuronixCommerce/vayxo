import { AdminDashboard } from "@/components/ex/admin-dashboard";
export const metadata = {
  title: "Moderation",
  robots: { index: false, follow: false },
};
export default function Page() {
  return <AdminDashboard />;
}
