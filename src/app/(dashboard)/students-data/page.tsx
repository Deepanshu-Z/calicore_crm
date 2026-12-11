import { getPackages, getStudentsDataByExpiry } from "@/lib/gym-queries";
import { getStudentsMonthData } from "@/lib/student-insights";
import { currentMonthKey } from "@/lib/finance";
import { StudentsDataWorkspace } from "@/components/students-data-workspace";

export const dynamic = "force-dynamic";

export default async function StudentsDataPage() {
  const month = currentMonthKey();
  // Expiry lists first: both loaders sync expired memberships before reading.
  const lists = await getStudentsDataByExpiry();
  const [monthly, packages] = await Promise.all([getStudentsMonthData(month), getPackages()]);

  return (
    <StudentsDataWorkspace
      initialData={{ ...lists, monthly }}
      packages={packages}
      currentMonth={month}
    />
  );
}
